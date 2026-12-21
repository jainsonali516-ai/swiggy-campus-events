// Stall photos: where to load them from, and shrinking a phone photo before upload.
export const photoUrl = (stallId, photoId) => `/api/stalls/${stallId}/photos/${photoId}`;

// Resize to at most 1280 px on the long side and save as JPEG (~150-300 KB),
// so uploads are quick on fest Wi-Fi and the database stays small.
export function shrinkPhoto(file, maxSide = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type)) { reject(new Error('Please choose a photo (JPG, PNG or WebP)')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This photo could not be opened. Try another one.')); };
    img.src = url;
  });
}
