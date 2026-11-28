export const maxWallpaperUrl = 128_000

export function readWallpaperUrl(input: unknown): string | undefined {
  if (typeof input !== 'string' || input.length > maxWallpaperUrl) return
  const value = input.trim()
  if (!value) return ''
  if (/^data:image\/(?:webp|jpeg|png|gif|avif);base64,[a-z\d+/]+={0,2}$/i.test(value)) return value
  if (value.length > 4096) return
  try {
    const url = new URL(value)
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password) return url.href
  } catch {
    return
  }
}
