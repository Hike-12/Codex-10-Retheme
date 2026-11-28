import { useEffect, useRef, useState } from 'react'
import type { WallpaperTokens } from '../../core/types'
import { readWallpaperUrl } from '../../core/wallpaper'
import type { Studio } from '../useStudio'
import { compressWallpaper } from '../wallpaperImage'
import { Slider } from '../../components/ui/Controls'

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function Backdrop({ theme, edit }: Pick<Studio, 'theme' | 'edit'>) {
  const { wallpaper, surfaceOpacity } = theme
  const [address, setAddress] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const request = useRef(0)
  const liveEdit = useRef(edit)
  const localImage = wallpaper.url.startsWith('data:')

  useEffect(() => { liveEdit.current = edit }, [edit])
  useEffect(() => () => { request.current++ }, [])

  function update(change: Partial<WallpaperTokens>) {
    liveEdit.current((current) => ({ ...current, wallpaper: { ...current.wallpaper, ...change } }))
  }

  function applyAddress() {
    if (address === null) return
    const url = readWallpaperUrl(address)
    if (url === undefined) {
      setError('Enter a valid HTTP or HTTPS image URL.')
      return
    }
    request.current++
    setUploading(false)
    setAddress(null)
    setError('')
    update({ url })
  }

  async function upload(file: File) {
    const current = ++request.current
    setUploading(true)
    setError('')
    try {
      const url = await compressWallpaper(file)
      if (request.current !== current) return
      setAddress(null)
      update({ url })
    } catch (failure) {
      if (request.current === current) {
        setError(failure instanceof Error ? failure.message : 'Could not open the image.')
      }
    } finally {
      if (request.current === current) setUploading(false)
    }
  }

  const tint = /^#[a-f\d]{6}$/i.test(wallpaper.veilColor) ? wallpaper.veilColor : '#000000'

  return <div className="ct-panel ct-backdrop">
    <label className="ct-stack">
      <span>Wallpaper URL</span>
      <input className="ct-field" type="url" value={address ?? (localImage ? '' : wallpaper.url)}
        placeholder={localImage ? 'Local image applied' : 'https://example.com/image.jpg'}
        onChange={(event) => { setAddress(event.currentTarget.value); setError('') }}
        onBlur={applyAddress} onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); applyAddress() }
        }} />
    </label>
    <div className="ct-stack">
      <label className="ct-stack">
        <span>{uploading ? 'Compressing image…' : 'Upload local image'}</span>
        <input className="ct-field" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void upload(file)
          }} />
      </label>
      {wallpaper.url && <button type="button" className="ct-button ct-remove-image" onClick={() => {
        request.current++
        setUploading(false)
        setAddress(null)
        setError('')
        update({ url: '' })
      }}>Remove wallpaper</button>}
      {error && <p role="status" className="ct-error">{error}</p>}
    </div>
    <div className="ct-backdrop-options">
      <label className="ct-stack">Sizing
        <select className="ct-field" value={wallpaper.size} onChange={(event) => {
          const size = event.currentTarget.value
          if (size === 'cover' || size === 'contain' || size === 'repeat') update({ size })
        }}>
          <option value="cover">Cover</option><option value="contain">Contain</option><option value="repeat">Tile</option>
        </select>
      </label>
      <label className="ct-stack">Position
        <select className="ct-field" value={wallpaper.position} onChange={(event) => {
          update({ position: event.currentTarget.value === 'top' ? 'top' : 'center' })
        }}>
          <option value="center">Center</option><option value="top">Top</option>
        </select>
      </label>
      <label className="ct-stack">Veil tint
        <input className="ct-field" type="color" value={tint}
          onChange={(event) => update({ veilColor: event.currentTarget.value })} />
      </label>
    </div>
    <Slider label="Veil tint opacity" value={wallpaper.veilOpacity} min={0} max={0.92} step={0.01}
      display={percent(wallpaper.veilOpacity)} onChange={(veilOpacity) => update({ veilOpacity })} />
    <Slider label="Card surface opacity" value={surfaceOpacity} min={0.2} max={1} step={0.01}
      display={percent(surfaceOpacity)} onChange={(value) => edit((current) => ({ ...current, surfaceOpacity: value }))} />
    <Slider label="Backdrop blur" value={wallpaper.blurPx} min={0} max={12} step={1}
      display={`${wallpaper.blurPx}px`} onChange={(blurPx) => update({ blurPx })} />
  </div>
}
