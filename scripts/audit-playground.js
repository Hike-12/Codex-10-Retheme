// Run with Chrome DevTools MCP evaluate_script in function mode on the playground.
async () => {
  const settle = async predicate => {
    const end = performance.now() + 4500
    while (performance.now() < end) {
      if (predicate()) return
      await new Promise(resolve => setTimeout(resolve, 35))
    }
    throw Error('Preview did not settle')
  }
  const stage = () => document.querySelector('[data-preview-stage]')
  const iframe = title => document.querySelector('iframe[title="' + title + '"]')
  const themed = () => iframe('Themed website')?.contentDocument
  const original = () => iframe('Original website')?.contentDocument
  const cases = []
  const parse = value => {
    if (!value.startsWith('rgb')) return null
    const parts = value.match(/[\d.]+/g)?.map(Number)
    return parts?.length >= 3 ? parts : null
  }
  const luminance = rgb => rgb.slice(0,3).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
    .reduce((sum,x,i) => sum + x * [.2126,.7152,.0722][i],0)
  const ratio = (a,b) => (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  for (const site of [...document.querySelectorAll('.play-sites button')]) {
    site.click()
    await settle(() => stage()?.getAttribute('aria-busy') === 'false' && themed()?.body)
    const presets = [['obsidian-studio','#0a0a0c'],['warm-editorial-paper','#f7f3eb'],['nordic-slate','#0f172a'],['terminal-phosphor','#090d0a'],['high-contrast-ink','#000000'],['soft-daylight','#fafafa']]
    for (const [id,bg] of presets) {
      document.querySelector('[data-preset-id="' + id + '"]').click()
      const paint = el => el?.ownerDocument.defaultView.getComputedStyle(el)
      await settle(() => paint(themed()?.documentElement)?.getPropertyValue('--ct-bg').trim() === bg && themed()?.querySelector('[data-chameleon-paint]'))
      const doc = themed()
      const source = original()
      const selector = 'pre code span, .badge, button, select, input, td, th, .docs-article a'
      const samples = [...doc.querySelectorAll(selector)].filter(el => el.getBoundingClientRect().height && (el.textContent.trim() || el.matches('input')))
      const low = samples.flatMap(el => {
        const fg=parse(paint(el).color)
        let bg
        for(let part=el; part; part=part.parentElement) {
          const color=parse(paint(part).backgroundColor)
          if(color && (color[3] ?? 1) >= .99) {bg=color;break}
        }
        const contrast = fg && bg && ratio(luminance(fg),luminance(bg))
        return contrast && contrast < 4.5 ? [[el.textContent.trim().slice(0,28),+contrast.toFixed(2)]] : []
      })
      const media = [...doc.querySelectorAll('img,svg path')].every((el,index) => {
        const peer = source.querySelectorAll('img,svg path')[index]
        return el.localName === 'img' ? el.getAttribute('src') === peer?.getAttribute('src') && el.naturalWidth > 0 : paint(el).fill === paint(peer)?.fill
      })
      const code = [...doc.querySelectorAll('pre code')].every(el=> /Consolas|monospace/.test(paint(el).fontFamily))
      cases.push({site:site.textContent,id,low,media,code,tables:doc.querySelector('td') ? paint(doc.querySelector('td')).borderBottomWidth : null})
    }
  }
  const failed = cases.filter(item => !item.media || !item.code || item.low.length || (item.tables && item.tables !== '1px'))
  if (cases.length !== 24 || failed.length) throw new Error(JSON.stringify(failed))
  return { cases: cases.length, viewport: [innerWidth, innerHeight], horizontalOverflow: document.documentElement.scrollWidth > innerWidth }
}
