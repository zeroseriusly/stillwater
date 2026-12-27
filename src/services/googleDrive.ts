import { createBackupPayload, mergePayloads } from '../storage/db';
import type { BackupPayload, StillwaterData } from '../types/models';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const BACKUP_FILE_NAME = 'stillwater-backup.json';

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleIdentityAccounts {
  oauth2: {
    initTokenClient: (config: {
      client_id: string;
      scope: string;
      callback: (resp: TokenResponse) => void;
      error_callback?: (err: { type?: string; message?: string }) => void;
    }) => {
      requestAccessToken: (options?: { prompt?: string }) => void;
    };
  };
}

declare global {
  interface Window {
    google?: {
      accounts?: GoogleIdentityAccounts;
    };
  }
}

let gsiLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

function requestAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google Sign-In is not ready yet. Please try again.'));
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                'Google Drive sign-in was cancelled or denied. Please try again.'
            )
          );
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || 'Could not open Google sign-in window.'));
      },
    });

    client.requestAccessToken({ prompt: '' });
  });
}

async function findBackupFileId(accessToken: string): Promise<string | null> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${BACKUP_FILE_NAME}' and trashed=false`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '5',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Could not check your private Google Drive folder.');
  }
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

async function downloadBackupFile(
  accessToken: string,
  fileId: string
): Promise<BackupPayload | null> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  try {
    return (await res.json()) as BackupPayload;
  } catch {
    return null;
  }
}

async function uploadBackupFile(
  accessToken: string,
  payload: BackupPayload,
  existingFileId: string | null
): Promise<void> {
  const metadata = existingFileId
    ? { name: BACKUP_FILE_NAME, mimeType: 'application/json' }
    : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };

  const boundary = `stillwater_boundary_${Date.now()}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw new Error('Could not save your backup to Google Drive. Please try again.');
  }
}

/**
 * Performs a safe two-way merge with the private `appDataFolder` backup in Google Drive.
 * Never touches regular Google Drive files, and never uploads local API keys or secrets.
 */
export async function syncWithGoogleDrive(
  clientId: string,
  localData: StillwaterData
): Promise<{ mergedData: StillwaterData; syncedAt: string; message: string }> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    throw new Error(
      'Please add your free Google Drive Client ID in Settings first (see SETUP_GUIDE.md for simple steps).'
    );
  }

  await loadGoogleIdentityScript();
  const accessToken = await requestAccessToken(trimmedClientId);

  const fileId = await findBackupFileId(accessToken);
  const remotePayload = fileId ? await downloadBackupFile(accessToken, fileId) : null;

  const syncedAt = new Date().toISOString();
  const merged = remotePayload ? mergePayloads(localData, remotePayload) : localData;
  const mergedWithSync: StillwaterData = {
    ...merged,
    settings: {
      ...merged.settings,
      lastSyncedAt: syncedAt,
      syncStatusMessage: remotePayload
        ? 'Merged and backed up to Google Drive.'
        : 'Created your private backup in Google Drive.',
    },
  };

  await uploadBackupFile(accessToken, createBackupPayload(mergedWithSync), fileId);

  return {
    mergedData: mergedWithSync,
    syncedAt,
    message: mergedWithSync.settings.syncStatusMessage!,
  };
}
