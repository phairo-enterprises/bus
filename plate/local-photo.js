// Keep the native picker in the keyboard action's user-activation event.
export function chooseLocalPhoto({camera, onPhoto, document = globalThis.document}) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  if (camera) input.setAttribute('capture', camera);
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onPhoto(file);
  };
  input.click();
}

export async function decodeLocalPhoto(file, browser = globalThis) {
  const image = new browser.Image();
  const url = browser.URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    browser.URL.revokeObjectURL(url);
  }
}
