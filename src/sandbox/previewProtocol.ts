import type { ThemeTokens } from '../core/types'

export type PreviewSide = 'before' | 'after'

export interface ConnectPreview {
  type: 'chameleon:connect'
  side: PreviewSide
}

export type PreviewCommand =
  | { type: 'theme'; theme: ThemeTokens | null; hidden: readonly string[] }
  | { type: 'pick' }
  | { type: 'scroll'; x: number; y: number }

export type PreviewEvent =
  | { type: 'ready' }
  | { type: 'progress'; percent: number | null }
  | { type: 'scroll'; x: number; y: number }
  | { type: 'hide'; selector: string }
  | { type: 'toggle' }
