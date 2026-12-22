export async function saveToGallery(uri: string, name: string): Promise<boolean> {
  const a = document.createElement('a');
  a.href = uri;
  a.download = `${name}.jpg`;
  a.click();
  return true;
}
