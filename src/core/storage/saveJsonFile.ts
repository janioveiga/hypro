import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function isShareCanceledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /cancel/i.test(msg);
}

async function cleanupOldCachedExports(): Promise<void> {
  try {
    const listing = await Filesystem.readdir({ path: '', directory: Directory.Cache });
    for (const entry of listing.files ?? []) {
      const name = typeof entry === 'string' ? entry : entry.name;
      if (/^(baygym-backup-|gymbay-).*\.json$/i.test(name)) {
        await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {});
      }
    }
  } catch {
    // Best-effort cleanup of prior cached exports
  }
}

export async function saveJsonFile(fileName: string, data: string): Promise<{ shared: boolean }> {
  if (Capacitor.isNativePlatform()) {
    await cleanupOldCachedExports();
    const written = await Filesystem.writeFile({
      path: fileName,
      data,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ title: 'Dados do GymBay', url: written.uri });
      return { shared: true };
    } catch (err) {
      if (isShareCanceledError(err)) {
        return { shared: false };
      }
      throw err;
    }
  }

  const url = URL.createObjectURL(new Blob([data], { type: 'application/json;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  return { shared: true };
}
