/**
 * Shrink a photo so its longest side is at most `max` pixels and return it as
 * base64 JPEG (no data: prefix). Phone photos are several MB; this is ~200 KB,
 * plenty to read a shelf tag.
 */
export async function shrinkPhoto(file: Blob, max = 1568): Promise<{ data: string; mediaType: 'image/jpeg' }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.85)
  return { data: url.slice(url.indexOf(',') + 1), mediaType: 'image/jpeg' }
}
