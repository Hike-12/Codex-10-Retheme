import { preservesSiteFont } from '../core/fontRegistry'
import { classifyColor } from '../core/luminance'
import type { Color } from '../core/luminance'
import { computedColorReader } from './computedColor'
import { buildPaintRule, buildThemeCss, paintAttribute, paintOptionsAttribute } from '../core/themeEngine'
import type { PaintRule } from '../core/themeEngine'
import type { ThemeTokens } from '../core/types'
import { sanitizeCustomCss } from './customCss'
import { removeThemeStyles, rulesId, variablesId, withoutThemeStyles, writeThemeStyle } from './stylesheets'

const batchLimit = 2500
const media = 'img,video,canvas,picture,svg,iframe,object,embed'
const excluded = 'head,[data-chameleon-ui]'
const protectedType = 'code,pre,kbd,samp,.cm-editor,.monaco-editor,[data-icon],[aria-hidden="true"],svg text'
const headings = 'h1,h2,h3,h4,h5,h6,[role="heading"]'
const sides = ['top', 'right', 'bottom', 'left'] as const

function hasText(element: Element): boolean {
  return element.matches('input,textarea,select') ||
    Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent?.trim())
}

function appliesToGlyph(element: Element, computed: CSSStyleDeclaration, view: Window): boolean {
  if (element.closest(protectedType) || preservesSiteFont(computed.fontFamily)) return true
  return [':before', ':after'].some((pseudo) => {
    const style = view.getComputedStyle(element, pseudo)
    return style.content !== 'none' && style.content !== 'normal' && preservesSiteFont(style.fontFamily)
  })
}

function readPaint(
  element: Element,
  computed: CSSStyleDeclaration,
  view: Window,
  onAccent: boolean,
  parseColor: (value: string) => Color | null,
): PaintRule {
  const paint: PaintRule = {}
  const background = parseColor(computed.backgroundColor)
  if (background && background.a > 0 && computed.backgroundImage === 'none' &&
      (background.a === 1 || computed.backdropFilter === 'none')) {
    paint.background = classifyColor(background, 'background')
    if (background.a < 1) paint.backgroundAlpha = Math.round(background.a * 1000) / 1000
  }
  // Theme direct text owners. Their children keep independent paint when scanned.
  if (hasText(element) || element.matches('a,button,[role="button"]')) {
    const color = parseColor(computed.color)
    if (color && color.a > 0) {
      paint.text = (paint.background === 'accent' || (!paint.background && onAccent))
        ? 'accent-text'
        : classifyColor(color, 'text')
    }
    if (!appliesToGlyph(element, computed, view) && !element.querySelector(protectedType)) {
      paint.font = element.closest(headings) ? 'heading' : 'body'
      const size = Number.parseFloat(computed.fontSize)
      if (Number.isFinite(size)) paint.fontSize = size
    }
  }

  const borders = sides.filter((side) => {
    const color = parseColor(computed.getPropertyValue(`border-${side}-color`))
    return color && color.a > 0 && Number.parseFloat(computed.getPropertyValue(`border-${side}-width`)) > 0
  })
  if (borders.length) paint.borders = borders.join(' ')
  if (borders.length || paint.background) paint.radius = true
  if (computed.boxShadow !== 'none') paint.shadow = true
  return paint
}

export class ThemeEngine {
  private observer: MutationObserver | undefined
  private listeners: AbortController | undefined
  private scanKey: string | undefined
  private debounce: number | undefined
  private idle: number | undefined
  private nextRuleId = 1
  private readonly rules = new Map<string, { id: number; css: string }>()
  private customSource = ''
  private customRules = ''
  private paintRules = ''
  private firstPaintReady = false

  constructor(
    private readonly document: Document,
    private readonly view: Window & typeof globalThis,
    private readonly resolveUrl: (path: string) => string,
    private readonly onFirstPaint?: () => void,
  ) {}

  apply(theme: ThemeTokens | null, hiddenSelectors: readonly string[] = []): void {
    if (!theme) {
      this.clear()
      this.markReady()
      return
    }
    const scanKey = JSON.stringify(hiddenSelectors)
    const paintOptions = [
      theme.typography.fontFamilyId !== 'site' ? 'font' : '',
      theme.geometry.borderRadius !== null ? 'radius' : '',
      theme.geometry.stripShadows ? 'shadow' : '',
    ].filter(Boolean).join(' ')
    const root = this.document.documentElement
    const css = buildThemeCss(theme, this.resolveUrl)
    if (scanKey === this.scanKey) {
      if (root.getAttribute(paintOptionsAttribute) !== paintOptions) root.setAttribute(paintOptionsAttribute, paintOptions)
      writeThemeStyle(this.document, variablesId, css)
      this.updateCustomCss(theme.customCss ?? '')
      return
    }
    this.clear(true)
    this.scanKey = scanKey
    root.setAttribute(paintOptionsAttribute, paintOptions)
    writeThemeStyle(this.document, variablesId, css)
    writeThemeStyle(this.document, rulesId, '')
    this.updateCustomCss(theme.customCss ?? '')

    const validSelectors = hiddenSelectors.filter((selector) => {
      try {
        this.document.querySelector(selector)
        return true
      } catch {
        return false
      }
    })
    let restart = false
    let scanning = false
    const scan = () => {
      scanning = true
      const walker = this.document.createTreeWalker(this.document.documentElement, this.view.NodeFilter.SHOW_ELEMENT)
      const accentContext = new WeakMap<Node, boolean>()
      const surfaceContext = new WeakMap<Node, boolean>()
      const activeRules = new Set<string>()
      const readColor = computedColorReader(this.document)

      const chunk = (deadline: IdleDeadline) => {
        this.idle = undefined
        const changes: Array<[Element, number | undefined]> = []
        let finished = false
        let addedRule = false
        withoutThemeStyles(this.document, () => {
          for (let count = 0; count < batchLimit && (count === 0 || deadline.timeRemaining() > 1); count++) {
            const element = walker.nextNode()
            if (!element) {
              finished = true
              break
            }
            if (!(element instanceof this.view.Element) || !element.isConnected) continue
            if (element.closest(excluded)) {
              if (element.hasAttribute(paintAttribute)) changes.push([element, undefined])
              continue
            }
            // Capture the site styles with the managed sheets temporarily disabled.

            const inheritedAccent = element.parentNode ? accentContext.get(element.parentNode) === true : false
            const computed = element.closest(media) ? undefined : this.view.getComputedStyle(element)
            const paint = computed ? readPaint(element, computed, this.view, inheritedAccent, readColor) : {}
            accentContext.set(element, paint.background ? paint.background === 'accent' : inheritedAccent)
            const withinSurface = Boolean(element.parentNode && surfaceContext.get(element.parentNode))
            const isSurface = element.localName !== 'body' &&
              (paint.background === 'surface' || paint.background === 'surface-elevated')
            if (isSurface && withinSurface) paint.layeredSurface = true
            surfaceContext.set(element, isSurface ||
              (withinSurface && computed?.backgroundImage === 'none' && paint.background !== 'accent'))
            if (validSelectors.some((selector) => element.matches(selector))) paint.hidden = true
            if (!Object.keys(paint).length) {
              if (element.hasAttribute(paintAttribute)) changes.push([element, undefined])
              continue
            }

            const key = JSON.stringify(paint)
            let rule = this.rules.get(key)
            if (!rule) {
              const id = this.nextRuleId++
              rule = { id, css: buildPaintRule(id, paint) }
              this.rules.set(key, rule)
              addedRule = true
            }
            activeRules.add(key)
            const id = rule.id
            if (element.getAttribute(paintAttribute) !== String(id)) changes.push([element, id])
          }
        })

        for (const [element, id] of changes) {
          if (id === undefined) element.removeAttribute(paintAttribute)
          else element.setAttribute(paintAttribute, String(id))
        }
        if (finished) {
          for (const key of this.rules.keys()) {
            if (!activeRules.has(key)) {
              this.rules.delete(key)
              addedRule = true
            }
          }
        }
        if (addedRule) {
          this.paintRules = Array.from(this.rules.values(), (rule) => rule.css).join('\n')
          this.writeRules()
        }
        if (!finished) this.idle = this.view.requestIdleCallback(chunk, { timeout: 120 })
        else {
          scanning = false
          this.markReady()
          if (restart) {
            restart = false
            this.idle = this.view.requestIdleCallback(scan, { timeout: 120 })
          }
        }
      }

      this.idle = this.view.requestIdleCallback(chunk, { timeout: 120 })
    }

    const schedule = (delay: number) => {
      this.view.clearTimeout(this.debounce)
      this.debounce = this.view.setTimeout(() => {
        if (scanning || this.idle !== undefined) restart = true
        else scan()
      }, delay)
    }
    const managed = `#${variablesId},#${rulesId},[data-chameleon-ui]`
    this.observer = new this.view.MutationObserver((records) => {
      if (records.some(({ target, type, attributeName, addedNodes, removedNodes }) => {
        if (attributeName === paintAttribute || attributeName === paintOptionsAttribute) return false
        const element = target instanceof this.view.Element ? target : target.parentElement
        if (element?.closest(managed) && attributeName !== 'data-chameleon-ui') return false
        if (type !== 'childList') return true
        return [...addedNodes, ...removedNodes].some((node) =>
          !(node instanceof this.view.Element && node.matches(managed)))
      })) schedule(120)
    })
    this.listeners = new this.view.AbortController()
    const options = { signal: this.listeners.signal }
    if ('navigation' in this.view && this.view.navigation instanceof this.view.EventTarget) {
      this.view.navigation.addEventListener('currententrychange', () => schedule(0), options)
    }
    this.view.addEventListener('popstate', () => schedule(0), options)
    this.view.addEventListener('resize', () => schedule(120), options)
    this.document.addEventListener('load', ({ target }) => {
      if (target instanceof this.view.HTMLLinkElement && target.relList.contains('stylesheet')) schedule(0)
    }, { ...options, capture: true })
    this.observer.observe(this.document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    })
    scan()
  }

  private markReady(): void {
    if (this.firstPaintReady) return
    this.firstPaintReady = true
    this.onFirstPaint?.()
  }

  private updateCustomCss(css: string): void {
    if (css === this.customSource) return
    this.customSource = css
    this.customRules = sanitizeCustomCss(css, this.view)
    this.writeRules()
  }

  private writeRules(): void {
    writeThemeStyle(this.document, rulesId, `${this.paintRules}\n${this.customRules}`)
  }

  clear(keepVariables = false): void {
    this.observer?.disconnect()
    this.listeners?.abort()
    this.view.clearTimeout(this.debounce)
    if (this.idle !== undefined) this.view.cancelIdleCallback(this.idle)
    this.observer = undefined
    this.idle = undefined
    this.scanKey = undefined
    this.rules.clear()
    this.nextRuleId = 1
    this.customSource = ''
    this.customRules = ''
    this.paintRules = ''
    removeThemeStyles(this.document, keepVariables)
    this.document.documentElement?.removeAttribute(paintOptionsAttribute)
    this.document.querySelectorAll(`[${paintAttribute}]`).forEach((element) => {
      element.removeAttribute(paintAttribute)
    })
  }
}
