const themeVariable = /var\(\s*--ct-(?:bg|surface(?:-elevated)?|(?:accent-)?text|muted|accent|border|radius|line-height|letter-spacing|font(?:-scale)?|heading-font|surface-opacity|page-paint)\s*\)/gi
const resourceFunction = /(?:url|src|image|(?:-webkit-)?image-set|attr|var|paint|element)\s*\(/i

export function sanitizeCustomCss(css: string, view: Window & typeof globalThis): string {
  if (!css.trim()) return ''
  const sheet = new view.CSSStyleSheet()
  sheet.replaceSync(css)

  function filter(group: CSSStyleSheet | CSSGroupingRule | CSSStyleRule): void {
    for (let index = group.cssRules.length - 1; index >= 0; index--) {
      const rule = group.cssRules[index]
      if (rule instanceof view.CSSStyleRule) {
        const { style } = rule
        for (const property of Array.from(style)) {
          const value = style.getPropertyValue(property)
          // Keep the override local to this document, including when presets are shared.
          if (property.startsWith('--') || value.includes('\\') || resourceFunction.test(value.replace(themeVariable, ''))) {
            style.removeProperty(property)
          } else {
            style.setProperty(property, value, 'important')
          }
        }
        filter(rule)
      } else if (rule instanceof view.CSSMediaRule || rule instanceof view.CSSSupportsRule ||
        rule instanceof view.CSSContainerRule) {
        filter(rule)
      } else {
        group.deleteRule(index)
      }
    }
  }

  filter(sheet)
  const rules = Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n')
  return rules ? `@layer chameleon-overrides{\n${rules}\n}` : ''
}
