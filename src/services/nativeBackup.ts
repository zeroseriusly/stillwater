import { Capacitor, registerPlugin } from '@capacitor/core';

export interface StillwaterBackupPlugin {
  saveToDownloads(options: {
    fileName: string;
    content: string;
  }): Promise<{ saved: boolean; location: string; uri?: string }>;
  shareBackup(options: {
    fileName: string;
    content: string;
  }): Promise<{ shared: boolean; fileName: string }>;
}

const StillwaterBackup = registerPlugin<StillwaterBackupPlugin>('StillwaterBackup');

export interface BackupActionResult {
  ok: boolean;
  cancelled?: boolean;
  location?: string;
  message: string;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function triggerWebDownload(fileName: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveBackupFile(fileName: string, json: string): Promise<BackupActionResult> {
  if (isNativeAndroid()) {
    const res = await StillwaterBackup.saveToDownloads({ fileName, content: json });
    return {
      ok: true,
      location: res.location,
      message: `Saved to ${res.location}`,
    };
  }

  triggerWebDownload(fileName, json);
  return {
    ok: true,
    location: fileName,
    message: `Downloaded ${fileName}`,
  };
}

export async function shareBackupFile(fileName: string, json: string): Promise<BackupActionResult> {
  if (isNativeAndroid()) {
    await StillwaterBackup.shareBackup({ fileName, content: json });
    return {
      ok: true,
      message: 'Pick Google Drive or Files to save your backup.',
    };
  }

  try {
    const file = new File([json], fileName, { type: 'application/json' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title: 'Stillwater Backup' });
      return {
        ok: true,
        message: 'Backup shared.',
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, cancelled: true, message: '' };
    }
  }

  triggerWebDownload(fileName, json);
  return {
    ok: true,
    location: fileName,
    message: 'Backup file downloaded. You can upload it to Google Drive.',
  };
}
