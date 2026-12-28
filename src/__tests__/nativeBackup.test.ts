import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pluginMocks = vi.hoisted(() => ({
  saveToDownloads: vi.fn(),
  shareBackup: vi.fn(),
  isNativePlatform: vi.fn(() => false),
  getPlatform: vi.fn(() => 'web'),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: pluginMocks.isNativePlatform,
    getPlatform: pluginMocks.getPlatform,
  },
  registerPlugin: () => ({
    saveToDownloads: pluginMocks.saveToDownloads,
    shareBackup: pluginMocks.shareBackup,
  }),
}));

import { isNativeAndroid, saveBackupFile, shareBackupFile } from '../services/nativeBackup';

describe('nativeBackup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pluginMocks.isNativePlatform.mockReturnValue(false);
    pluginMocks.getPlatform.mockReturnValue('web');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('triggers a Blob download on web and defers revoking the object URL', async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:mock-backup');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });

    const clickedDownloads: string[] = [];
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === 'a') {
        vi.spyOn(el as HTMLAnchorElement, 'click').mockImplementation(() => {
          clickedDownloads.push((el as HTMLAnchorElement).download);
        });
      }
      return el;
    });

    const res = await saveBackupFile('stillwater-backup-2026-12-28.json', '{"hello":"world"}');

    expect(isNativeAndroid()).toBe(false);
    expect(res).toEqual({
      ok: true,
      location: 'stillwater-backup-2026-12-28.json',
      message: 'Downloaded stillwater-backup-2026-12-28.json',
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickedDownloads).toEqual(['stillwater-backup-2026-12-28.json']);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-backup');
    vi.useRealTimers();
  });

  it('falls back to downloading on web when navigator.share is unavailable', async () => {
    const createObjectURL = vi.fn(() => 'blob:mock-share');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });

    const clickedDownloads: string[] = [];
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === 'a') {
        vi.spyOn(el as HTMLAnchorElement, 'click').mockImplementation(() => {
          clickedDownloads.push((el as HTMLAnchorElement).download);
        });
      }
      return el;
    });

    const res = await shareBackupFile('stillwater-backup-2026-12-28.json', '{"ok":true}');

    expect(res).toEqual({
      ok: true,
      location: 'stillwater-backup-2026-12-28.json',
      message: 'Backup file downloaded. You can upload it to Google Drive.',
    });
    expect(clickedDownloads).toEqual(['stillwater-backup-2026-12-28.json']);
  });

  it('uses the native Android plugin for saveToDownloads', async () => {
    pluginMocks.isNativePlatform.mockReturnValue(true);
    pluginMocks.getPlatform.mockReturnValue('android');
    pluginMocks.saveToDownloads.mockResolvedValue({
      saved: true,
      location: 'Downloads/Stillwater/stillwater-backup-2026-12-28.json',
    });

    const res = await saveBackupFile('stillwater-backup-2026-12-28.json', '{"android":true}');

    expect(isNativeAndroid()).toBe(true);
    expect(pluginMocks.saveToDownloads).toHaveBeenCalledWith({
      fileName: 'stillwater-backup-2026-12-28.json',
      content: '{"android":true}',
    });
    expect(res).toEqual({
      ok: true,
      location: 'Downloads/Stillwater/stillwater-backup-2026-12-28.json',
      message: 'Saved to Downloads/Stillwater/stillwater-backup-2026-12-28.json',
    });
  });

  it('uses the native Android plugin for shareBackup', async () => {
    pluginMocks.isNativePlatform.mockReturnValue(true);
    pluginMocks.getPlatform.mockReturnValue('android');
    pluginMocks.shareBackup.mockResolvedValue({
      shared: true,
      fileName: 'stillwater-backup-2026-12-28.json',
    });

    const res = await shareBackupFile('stillwater-backup-2026-12-28.json', '{"share":true}');

    expect(pluginMocks.shareBackup).toHaveBeenCalledWith({
      fileName: 'stillwater-backup-2026-12-28.json',
      content: '{"share":true}',
    });
    expect(res).toEqual({
      ok: true,
      message: 'Pick Google Drive or Files to save your backup.',
    });
  });
});
