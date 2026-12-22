const cancelled = (e: unknown) => (e as Error)?.name === 'AbortError';

export async function sharePhotoFile(url: string, name: string) {
  const blob = await (await fetch(url)).blob();
  const type = blob.type || 'image/jpeg';
  const full = `${name}.${type === 'image/png' ? 'png' : 'jpg'}`;
  const files = [new File([blob], full, { type })];
  if (navigator.canShare?.({ files })) {
    try { return await navigator.share({ files }); } catch (e) { if (cancelled(e)) return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = full;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function shareMessage(text: string): Promise<'shared' | 'copied'> {
  if ('share' in navigator) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (cancelled(e)) return 'shared'; }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
