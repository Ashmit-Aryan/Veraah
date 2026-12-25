/** Makes a photo from a phone or camera small enough for the shop. Runs in the browser only. */

/** The longest side in pixels: sharp on a phone and in a product page's gallery. */
const LONGEST_SIDE = 1200;

/** The photo as a JPG in base64; the backend makes it a WebP, so little is lost here. Drawing it again also drops what the camera hid in it, like the place. */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const photo = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(photo.width * scale));
  canvas.height = Math.max(1, Math.round(photo.height * scale));
  const draw = canvas.getContext('2d')!;
  draw.fillStyle = 'white'; // a JPG can't be see-through
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.imageSmoothingQuality = 'high';
  draw.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return canvas.toDataURL('image/jpeg', 0.92).split(',')[1]!;
}
