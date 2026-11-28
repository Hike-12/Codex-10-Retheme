import { maxWallpaperUrl } from '../core/wallpaper'

function encodeWallpaper(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality)
  if (webp.startsWith('data:image/webp;base64,')) return webp
  const jpeg = canvas.toDataURL('image/jpeg', quality)
  if (jpeg.startsWith('data:image/jpeg;base64,')) return jpeg
  throw new Error('This browser could not encode a WebP or JPEG wallpaper.')
}

export async function compressWallpaper(file: File): Promise<string> {
  if (!/^image\/(?:jpeg|webp|avif|png|gif|bmp)$/.test(file.type) || file.size > 20_000_000) {
    throw new Error('Choose a JPEG, PNG, WebP, AVIF, GIF, or BMP under 20 MB.')
  }

  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not compress the image.')
    const largestSide = Math.max(image.width, image.height)
    for (const [maxSide, quality] of [[1600, 0.8], [1200, 0.72], [900, 0.68], [640, 0.62], [420, 0.58]] as const) {
      const scale = Math.min(1, maxSide / largestSide)
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const url = encodeWallpaper(canvas, quality)
      if (url.length <= maxWallpaperUrl) return url
    }
  } finally {
    image.close()
  }
  throw new Error('This image is too large after compression. Try a smaller one.')
}
