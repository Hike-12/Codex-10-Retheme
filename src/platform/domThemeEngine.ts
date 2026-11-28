import { classifyColor, parseColor } from '../core/luminance'
import { buildPaintRule, buildThemeCss, paintAttribute } from '../core/themeEngine'
import type { PaintRule } from '../core/themeEngine'
import type { ThemeTokens } from '../core/types'
import { sanitizeCustomCss } from './customCss'
import { removeThemeStyles, rulesId, variablesId, withoutThemeStyles, writeThemeStyle } from './stylesheets'

const batchLimit = 2500
const media = 'img,video,canvas,picture,svg,iframe,object,embed'
const excluded = 'head,[data-chameleon-ui]'
const protectedType = 'code,pre,kbd,samp,[data-icon],[aria-hidden="true"]'
const iconFont = /material (?:icons|symbols)|font\s*awesome|codicon|glyphicons|icomoon/i
const headings = 'h1,h2,h3,h4,h5,h6,[role="heading"]'
const sides = ['top', 'right', 'bottom', 'left'] as const

function hasText(element: Element): boolean {
  return element.matches('input,textarea,select') ||
    Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent?.trim())
}

function appliesToGlyph(element: Element, computed: CSSStyleDeclaration, view: Window): boolean {
  if (element.closest(protectedType) || iconFont.test(computed.fontFamily)) return true
  return [':before', ':after'].some((pseudo) => {
    const style = view.getComputedStyle(element, pseudo)
    return style.content !== 'none' && style.content !== 'normal' && iconFont.test(style.fontFamily)
  })
}

function readPaint(
  element: Element,
  computed: CSSStyleDeclaration,
  view: Window,
  theme: ThemeTokens,
  onAccent: boolean,
): PaintRule {
  const paint: PaintRule = {}
  const background = parseColor(computed.backgroundColor)
  if (background && background.a > 0 && computed.backgroundImage === 'none') {
    paint.background = classifyColor(background, 'background')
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
      if (theme.typography.fontFamilyId !== 'site') paint.font = element.closest(headings) ? 'heading' : 'body'
      const size = Number.parseFloat(computed.fontSize)
      if (Number.isFinite(size)) paint.fontSize = size
    }
  }

  const borders = sides.filter((side) => {
    const color = parseColor(computed.getPropertyValue(`border-${side}-color`))
    return color && color.a > 0 && Number.parseFloat(computed.getPropertyValue(`border-${side}-width`)) > 0
  })
  if (borders.length) paint.borders = borders.join(' ')
  if (theme.geometry.borderRadius !== null && (borders.length || paint.background)) paint.radius = true
  if (theme.geometry.stripShadows && computed.boxShadow !== 'none') paint.shadow = true
  return paint
}

export class ThemeEngine {
  private observer: MutationObserver | undefined
  private scanKey: string | undefined
  private debounce: number | undefined
  private idle: number | undefined
  private nextRuleId = 1
  private readonly rules = new Map<string, { id: number; css: string }>()
  private customSource = ''
  private customRules = ''
  private paintRules = ''

  constructor(
    private readonly document: Document,
    private readonly view: Window & typeof globalThis,
    private readonly resolveUrl: (path: string) => string,
  ) {}

  apply(theme: ThemeTokens | null, hiddenSelectors: readonly string[] = []): void {
    if (!theme) {
      this.clear()
      return
    }
    const scanKey = JSON.stringify([
      theme.typography.fontFamilyId === 'site',
      theme.geometry.borderRadius === null,
      theme.geometry.stripShadows,
      hiddenSelectors,
    ])
    const css = buildThemeCss(theme, this.resolveUrl)
    if (scanKey === this.scanKey) {
      writeThemeStyle(this.document, variablesId, css)
      this.updateCustomCss(theme.customCss ?? '')
      return
    }
    this.clear()
    this.scanKey = scanKey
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
      const activeRules = new Set<string>()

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
            const paint = element.closest(media) ? {} : readPaint(element, this.view.getComputedStyle(element), this.view, theme, inheritedAccent)
            accentContext.set(element, paint.background ? paint.background === 'accent' : inheritedAccent)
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
          if (restart) {
            restart = false
            this.idle = this.view.requestIdleCallback(scan, { timeout: 120 })
          }
        }
      }

      this.idle = this.view.requestIdleCallback(chunk, { timeout: 120 })
    }

    this.observer = new this.view.MutationObserver((records) => {
      const managed = `#${variablesId},#${rulesId}`
      if (!records.some(({ target, type, addedNodes, removedNodes }) => {
        if (target instanceof this.view.Element && target.closest(managed)) return false
        if (type !== 'childList') return true
        return [...addedNodes, ...removedNodes].some((node) => !(node instanceof this.view.Element && node.matches(managed)))
      })) return
      this.view.clearTimeout(this.debounce)
      this.debounce = this.view.setTimeout(() => {
        if (scanning || this.idle !== undefined) restart = true
        else scan()
      }, 120)
    })
    this.observer.observe(this.document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'id', 'hidden', 'data-icon', 'aria-hidden'],
    })
    scan()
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

  clear(): void {
    this.observer?.disconnect()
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
    removeThemeStyles(this.document)
    this.document.querySelectorAll(`[${paintAttribute}]`).forEach((element) => {
      element.removeAttribute(paintAttribute)
    })
  }
}
