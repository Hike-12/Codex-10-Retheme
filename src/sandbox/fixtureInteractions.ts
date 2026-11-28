export function connectFixtures(themed: Document, original: Document): () => void {
  const view = themed.defaultView
  const mirror = original.defaultView
  if (!view || !mirror) return () => {}

  const controller = new AbortController()
  const options = { signal: controller.signal }
  const pages = [themed, original]
  const cart = new Map<string, { quantity: number; price: number }>()

  function dialogs(id: string): HTMLDialogElement[] {
    return pages.flatMap((document) => {
      const dialog = document.querySelector<HTMLDialogElement>(`dialog#${CSS.escape(id)}`)
      return dialog ? [dialog] : []
    })
  }

  function updateCart() {
    let quantity = 0
    let total = 0
    for (const item of cart.values()) {
      quantity += item.quantity
      total += item.quantity * item.price
    }
    for (const document of pages) {
      const count = document.querySelector('[data-cart-count]')
      const price = document.querySelector('[data-cart-total]')
      const lines = document.querySelector('[data-cart-items]')
      if (count) count.textContent = String(quantity)
      if (price) price.textContent = `$${total.toFixed(2)}`
      if (lines) lines.replaceChildren(...[...cart].map(([name, item]) => {
        const line = document.createElement('p')
        line.textContent = `${item.quantity} × ${name}`
        return line
      }))
    }
  }

  view.addEventListener('scroll', () => mirror.scrollTo(view.scrollX, view.scrollY), { ...options, passive: true })
  themed.addEventListener('click', (event) => {
    const element = event.target instanceof view.Element ? event.target : null
    if (!element) return
    const link = element.closest<HTMLAnchorElement>('a[href^="#"]')
    const button = element.closest('button')
    if (link) {
      event.preventDefault()
      themed.getElementById(link.hash.slice(1))?.scrollIntoView()
    }
    if (!button) return

    const { action, add, price } = button.dataset
    if (action === 'close') {
      const id = button.closest('dialog')?.id
      if (id) for (const dialog of dialogs(id)) dialog.close()
    } else if (action) {
      const targets = dialogs(action)
      if (targets.length) view.frameElement?.scrollIntoView({ block: 'nearest' })
      for (const dialog of targets) if (!dialog.open) dialog.showModal()
    } else if (add && price) {
      const quantity = (cart.get(add)?.quantity ?? 0) + 1
      cart.set(add, { quantity, price: Number(price) })
      updateCart()
    } else if (button.hasAttribute('data-like')) {
      const index = [...themed.querySelectorAll('[data-like]')].indexOf(button)
      for (const document of pages) {
        const control = document.querySelectorAll('[data-like]')[index]
        const label = control?.lastElementChild
        if (!label) continue
        const liked = control.getAttribute('aria-pressed') === 'true'
        const count = Number.parseInt(label.textContent ?? '', 10)
        control.setAttribute('aria-pressed', String(!liked))
        label.textContent = `${count + (liked ? -1 : 1)} likes`
        const glyph = control.firstElementChild
        if (glyph) glyph.textContent = liked ? '♡' : '♥'
      }
    }
  }, options)
  themed.addEventListener('input', (event) => {
    const target = event.target
    if (!(target instanceof view.HTMLInputElement || target instanceof view.HTMLSelectElement)) return
    const index = [...themed.querySelectorAll('input,select')].indexOf(target)
    const peer = original.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')[index]
    if (peer) peer.value = target.value

    if (target.hasAttribute('data-filter')) {
      for (const document of pages) {
        for (const card of document.querySelectorAll<HTMLElement>('[data-category]')) {
          card.hidden = target.value !== 'All' && card.dataset.category !== target.value
        }
      }
    }
  }, options)
  themed.addEventListener('submit', (event) => {
    const form = event.target
    if (!(form instanceof view.HTMLFormElement) || !form.hasAttribute('data-fixture-form')) return
    event.preventDefault()
    const index = [...themed.querySelectorAll('form')].indexOf(form)
    for (const document of pages) {
      const status = document.querySelectorAll('form')[index]?.querySelector('[role="status"]')
      if (status) status.textContent = 'Demo submitted.'
    }
  }, options)
  themed.addEventListener('close', (event) => {
    if (event.target instanceof view.HTMLDialogElement) {
      const peer = original.getElementById(event.target.id)
      if (peer instanceof mirror.HTMLDialogElement && peer.open) peer.close()
    }
  }, { ...options, capture: true })

  return () => controller.abort()
}
