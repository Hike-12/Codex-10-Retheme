import { preservesSiteFont } from '../core/fontRegistry'
import { classifyColor } from '../core/luminance'
import type { Color } from '../core/luminance'
import { computedColorReader } from './computedColor'
import { buildPaintRule, buildThemeCss, paintAttribute, paintOptionsAttribute } from '../core/themeEngine'
import type { PaintRule } from '../core/themeEngine'
import { themeScanPercent } from '../core/themeProgress'
import type { ThemeTokens } from '../core/types'
import { sanitizeCustomCss } from './customCss'
import { cachedElementLimit, packPaintSamples, paintKeys, paintMediaQueries, paintProfile, paintSamples } from './paintCache'
import type { PaintCacheEntry, PaintSample } from './paintCache'
import { removeThemeStyles, rulesId, variablesId, withoutThemeStyles, writeThemeStyle } from './stylesheets'

const batchLimit = 2500
const scanTimeout = 12
const foregroundBudget = 8
const frameTimeout = 64
const initialPaintInterval = 3
const idleBudget = 6
const noIdleTime = () => 0
const media = 'img,video,canvas,picture,svg,iframe,object,embed'
const excluded = 'head,[data-chameleon-ui]'
const managed = `#${variablesId},#${rulesId},[data-chameleon-ui]`
const stylesheet = 'style,link[rel~="stylesheet"]'
const protectedType = 'code,pre,kbd,samp,.cm-editor,.monaco-editor,[data-icon],[aria-hidden="true"],svg text'
const headings = 'h1,h2,h3,h4,h5,h6,[role="heading"]'
const sides = ['top', 'right', 'bottom', 'left'] as const

function clearPaintMarkers(element: Element): void {
  if (element.hasAttribute(paintAttribute)) element.removeAttribute(paintAttribute)
  for (const child of element.querySelectorAll(`[${paintAttribute}]`)) child.removeAttribute(paintAttribute)
}

function hasText(element: Element): boolean {
  if (element.matches('input,textarea,select')) return true
  for (let node = element.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 3 && /\S/.test(node.nodeValue ?? '')) return true
  }
  return false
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
  textOwner: boolean,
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
  if (textOwner) {
    const color = parseColor(computed.color)
    if (color && color.a > 0) {
      paint.text = (paint.background === 'accent' || (!paint.background && onAccent))
        ? 'accent-text'
        : classifyColor(color, 'text')
    }
    if ((!element.childElementCount || !element.querySelector(protectedType)) && !appliesToGlyph(element, computed, view)) {
      paint.font = element.closest(headings) ? 'heading' : 'body'
      const size = Number.parseFloat(computed.fontSize)
      if (Number.isFinite(size)) paint.fontSize = size
    }
  }

  const borders = sides.filter((side) => {
    if (!(Number.parseFloat(computed.getPropertyValue(`border-${side}-width`)) > 0)) return false
    const color = parseColor(computed.getPropertyValue(`border-${side}-color`))
    return color && color.a > 0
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
  private cacheWrite: number | undefined
  private cancelScan: (() => void) | undefined
  private nextRuleId = 1
  private readonly rules = new Map<string, { id: number; css: string }>()
  private customSource = ''
  private customRules = ''
  private paintRules = ''
  private firstPaintReady = false
  private progress: number | null = null
  private cachedPaint: PaintCacheEntry | undefined

  constructor(
    private readonly document: Document,
    private readonly view: Window & typeof globalThis,
    private readonly resolveUrl: (path: string) => string,
    private readonly onFirstPaint?: () => void,
    private readonly onProgress?: (percent: number | null) => void,
    private readonly savePaintCache?: (entry: PaintCacheEntry) => void,
  ) {}

  restorePaintCache(entry: PaintCacheEntry | undefined): void {
    this.cachedPaint = entry
  }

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
    const skipMedia = !validSelectors.length
    const wanted = new Map<Element, boolean>()
    const contexts = new WeakMap<Element, number>()
    const textOwners = new WeakMap<Element, boolean>()
    const readColor = computedColorReader(this.document)
    let profile: number | undefined
    let samples = new Map<number, PaintSample>()
    let samplesChanged = false
    let wholePage = false
    let initial = true

    const persist = () => {
      this.cacheWrite = undefined
      if (profile === undefined || !samplesChanged || wholePage || !samples.size) return
      samplesChanged = false
      this.cachedPaint = packPaintSamples(profile, samples)
      this.savePaintCache?.(this.cachedPaint)
    }

    function enqueue(element: Element, subtree: boolean): void {
      if (!element.isConnected || element.closest(excluded)) return
      if (skipMedia && element.closest(media)) {
        clearPaintMarkers(element)
        return
      }
      if (element === root) {
        wholePage = true
        return
      }
      wanted.set(element, subtree || wanted.get(element) === true)
    }

    const flush = () => {
      const full = initial || wholePage
      if (!full && !wanted.size) return
      const first = initial
      initial = wholePage = false
      const targets = new Map(wanted)
      wanted.clear()
      const scanRoot = this.document.documentElement
      let useCachedPage = false
      if (full && this.savePaintCache) {
        const nextProfile = paintProfile(this.document, this.view)
        if (profile !== nextProfile) {
          profile = nextProfile
          const previous = this.cachedPaint?.profile === profile ? this.cachedPaint : undefined
          samples = previous ? paintSamples(previous) : new Map()
          samplesChanged = false
          useCachedPage = Boolean(previous)
        }
      }
      const keyFor = profile !== undefined ? paintKeys() : undefined
      const activeRules = full ? new Set<string>() : undefined
      const body = this.document.body
      const total = first && this.onProgress && body ? body.getElementsByTagName('*').length + 1 : 0
      let scanned = 0
      if (total) this.reportProgress(0)

      const view = this.view
      const document = this.document
      function* nodes(): Generator<{ element: Element; subtree: boolean }> {
        if (full) {
          targets.clear()
          targets.set(scanRoot, true)
        }
        for (const [element, subtree] of targets) {
          if (!element.isConnected) continue
          let covered = false
          for (let parent = element.parentElement; parent; parent = parent.parentElement) {
            if (!targets.get(parent)) continue
            covered = true
            break
          }
          if (covered) continue
          if (element !== scanRoot) yield { element, subtree }
          if (!subtree) continue
          const walker = document.createTreeWalker(element, view.NodeFilter.SHOW_ELEMENT, {
            acceptNode(node) {
              if (!(node instanceof view.Element) || node.matches(excluded)) return view.NodeFilter.FILTER_REJECT
              if (skipMedia && node.matches(media)) {
                if (!first) clearPaintMarkers(node)
                if (total) scanned += node.getElementsByTagName('*').length + 1
                return view.NodeFilter.FILTER_REJECT
              }
              return view.NodeFilter.FILTER_ACCEPT
            },
          })
          for (let child = walker.nextNode(); child; child = walker.nextNode()) {
            if (child instanceof view.Element) yield { element: child, subtree }
          }
        }
      }

      const work = nodes()
      let position: ReturnType<typeof work.next> | undefined
      const changes: Array<[Element, number | undefined]> = []
      let addedRule = false
      let batches = 0
      const chunk = (timeRemaining: () => number, budget: number) => {
        let finished = false
        let computedSheet = false
        let minimumEnd: number | undefined
        const hasTime = () => {
          const now = this.view.performance.now()
          minimumEnd ??= now + budget
          return now < minimumEnd || timeRemaining() > 1
        }

        const updateElement = (element: Element, subtree: boolean, key: number | undefined, nativePaint: PaintRule, context: number, cached: boolean) => {
          const previous = contexts.get(element)
          contexts.set(element, context)
          if (!subtree && previous !== context) {
            for (const child of element.children) enqueue(child, true)
          }

          const nativeKey = Object.keys(nativePaint).length ? JSON.stringify(nativePaint) : ''
          if (key !== undefined && !cached) {
            const sample = samples.get(key)
            if ((!sample || sample.context !== context || JSON.stringify(sample.paint) !== JSON.stringify(nativePaint)) &&
                (sample || samples.size < cachedElementLimit)) {
              samples.set(key, { paint: nativePaint, context })
              samplesChanged = true
            }
          }

          const hidden = validSelectors.some((selector) => element.matches(selector))
          const paint = hidden ? { ...nativePaint, hidden: true as const } : nativePaint
          const ruleKey = hidden ? JSON.stringify(paint) : nativeKey
          if (!ruleKey) {
            if (element.hasAttribute(paintAttribute)) changes.push([element, undefined])
            return
          }
          let rule = this.rules.get(ruleKey)
          if (!rule) {
            const id = this.nextRuleId++
            rule = { id, css: buildPaintRule(id, paint) }
            this.rules.set(ruleKey, rule)
            addedRule = true
          }
          activeRules?.add(ruleKey)
          if (element.getAttribute(paintAttribute) !== String(rule.id)) changes.push([element, rule.id])
        }

        let needsNative = false
        const process = () => {
          for (let count = 0; count < batchLimit && (count === 0 || hasTime()); count++) {
            position ??= work.next()
            if (position.done) {
              finished = true
              break
            }
            const { element, subtree } = position.value
            if (!element.isConnected || element.closest(excluded)) {
              position = undefined
              continue
            }

            const text = hasText(element)
            const parent = element.parentElement
            const parentContext = parent ? contexts.get(parent) ?? 0 : 0
            const inMedia = Boolean(element.closest(media))
            const key = inMedia ? undefined : keyFor?.(element, parentContext, text)
            const cacheable = key !== undefined && !element.matches('input,textarea,select,:focus')
            const cached = cacheable && (useCachedPage || !contexts.has(element)) ? samples.get(key) : undefined
            if (!cached && !computedSheet && !inMedia) {
              needsNative = true
              break
            }
            textOwners.set(element, text)
            if (cached) {
              updateElement(element, subtree, key, cached.paint, cached.context, true)
            } else {
              const computed = inMedia ? undefined : this.view.getComputedStyle(element)
              const inheritedAccent = Boolean(parentContext & 1)
              const paint = computed ? readPaint(element, computed, this.view, inheritedAccent,
                text || element.matches('a,button,[role="button"]'), readColor) : {}
              const accent = paint.background ? paint.background === 'accent' : inheritedAccent
              const withinSurface = Boolean(parentContext & 2)
              const isSurface = element.localName !== 'body' &&
                (paint.background === 'surface' || paint.background === 'surface-elevated')
              if (isSurface && withinSurface) paint.layeredSurface = true
              const surface = isSurface || (withinSurface && computed?.backgroundImage === 'none' && paint.background !== 'accent')
              updateElement(element, subtree, cacheable ? key : undefined, paint, Number(accent) | (surface ? 2 : 0), false)
            }
            scanned++
            position = undefined
          }
        }

        process()
        if (needsNative) withoutThemeStyles(this.document, () => {
          computedSheet = true
          process()
        })

        if (finished && activeRules) {
          for (const key of this.rules.keys()) {
            if (activeRules.has(key)) continue
            this.rules.delete(key)
            addedRule = true
          }
        }
        // Paint the first results immediately, then group writes to avoid repeated layout.
        const publish = finished || !first || batches % initialPaintInterval === 0
        batches++
        if (publish) {
          for (const [element, id] of changes) {
            if (id === undefined) element.removeAttribute(paintAttribute)
            else if (element.isConnected && (!skipMedia || !element.closest(media))) {
              element.setAttribute(paintAttribute, String(id))
            }
          }
          changes.length = 0
          if (addedRule) {
            this.paintRules = Array.from(this.rules.values(), (rule) => rule.css).join('\n')
            this.writeRules()
            addedRule = false
          }
        }
        if (!finished) {
          if (total) this.reportProgress(themeScanPercent(scanned, total))
          this.queueScan(chunk, first, publish)
          return
        }
        this.cancelScan = undefined
        if (total) this.reportProgress(null)
        this.markReady()
        if (first && samplesChanged) persist()
        else if (samplesChanged) this.cacheWrite ??= this.view.setTimeout(persist, 1200)
        schedule()
      }
      this.queueScan(chunk, first)
    }

    const schedule = () => {
      if (this.cancelScan || (!initial && !wholePage && !wanted.size)) return
      this.queueScan(() => {
        this.cancelScan = undefined
        flush()
      })
    }
    const rescan = () => {
      wholePage = true
      schedule()
    }

    this.observer = new this.view.MutationObserver((records) => {
      for (const { target, type, attributeName, oldValue, addedNodes, removedNodes, nextSibling, previousSibling } of records) {
        if (attributeName === paintAttribute || attributeName === paintOptionsAttribute) continue
        const element = target instanceof this.view.Element ? target : target.parentElement
        if (!element || element.closest(managed)) continue
        if (element.closest(stylesheet)) {
          wholePage = true
          continue
        }
        if (type === 'attributes') {
          if (attributeName && element.getAttribute(attributeName) === oldValue) continue
          enqueue(element, true)
        } else if (type === 'characterData') {
          if (textOwners.get(element) !== hasText(element)) enqueue(element, false)
        } else {
          const changed = [...addedNodes, ...removedNodes]
          if (!changed.some((node) => !(node instanceof this.view.Element && node.matches(managed)))) continue
          if (addedNodes.length && removedNodes.length && changed.every((node) => node.nodeType === 3) &&
              textOwners.get(element) === hasText(element)) continue
          enqueue(element, false)
          for (const node of changed) {
            if (node instanceof this.view.Element && (node.matches(stylesheet) || node.querySelector(stylesheet))) wholePage = true
          }
          for (const node of addedNodes) if (node instanceof this.view.Element) enqueue(node, true)
          for (const node of [nextSibling, previousSibling]) if (node instanceof this.view.Element) enqueue(node, false)
        }
      }
      schedule()
    })
    this.listeners = new this.view.AbortController()
    const options = { signal: this.listeners.signal }
    this.view.addEventListener('hashchange', rescan, options)
    for (const query of paintMediaQueries) this.view.matchMedia(query).addEventListener('change', rescan, options)
    this.view.addEventListener('resize', () => {
      this.view.clearTimeout(this.debounce)
      this.debounce = this.view.setTimeout(rescan, 120)
    }, options)
    this.document.addEventListener('load', ({ target }) => {
      if (target instanceof this.view.HTMLLinkElement && target.relList.contains('stylesheet')) rescan()
    }, { ...options, capture: true })
    this.observer.observe(this.document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeOldValue: true,
    })
    flush()
  }

  private queueScan(work: (timeRemaining: () => number, budget: number) => void, first = false, afterPaint = false): void {
    if (first && this.document.visibilityState === 'visible') {
      if (!afterPaint) {
        const timer = this.view.setTimeout(() => work(noIdleTime, foregroundBudget), 0)
        this.cancelScan = () => this.view.clearTimeout(timer)
        return
      }
      let paintTask: number | undefined
      const run = () => {
        cancel()
        work(noIdleTime, this.document.visibilityState === 'visible' ? foregroundBudget : idleBudget)
      }
      // Leave a rendering opportunity between initial batches, even with a busy page.
      const frame = this.view.requestAnimationFrame(() => { paintTask = this.view.setTimeout(run, 0) })
      const fallback = this.view.setTimeout(run, frameTimeout)
      const cancel = () => {
        this.view.cancelAnimationFrame(frame)
        this.view.clearTimeout(fallback)
        this.view.clearTimeout(paintTask)
      }
      this.cancelScan = cancel
    } else {
      const idle = this.view.requestIdleCallback((deadline) => work(() => deadline.timeRemaining(), idleBudget), {
        timeout: scanTimeout,
      })
      this.cancelScan = () => this.view.cancelIdleCallback(idle)
    }
  }

  private reportProgress(percent: number | null): void {
    if (this.progress === percent) return
    this.progress = percent
    this.onProgress?.(percent)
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
    this.view.clearTimeout(this.cacheWrite)
    this.cancelScan?.()
    this.observer = undefined
    this.cancelScan = undefined
    this.cacheWrite = undefined
    this.scanKey = undefined
    this.rules.clear()
    this.nextRuleId = 1
    this.customSource = ''
    this.customRules = ''
    this.paintRules = ''
    this.reportProgress(null)
    removeThemeStyles(this.document, keepVariables)
    this.document.documentElement?.removeAttribute(paintOptionsAttribute)
    this.document.querySelectorAll(`[${paintAttribute}]`).forEach((element) => {
      element.removeAttribute(paintAttribute)
    })
  }
}
