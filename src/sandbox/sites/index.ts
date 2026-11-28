import { dashboard } from './dashboard'
import { docs } from './docs'
import { feed } from './feed'
import { fixtureCss } from './fixtureCss'
import { store } from './store'

export const sites = { docs, dashboard, feed, store }
export type SiteId = keyof typeof sites

export function fixtureHtml(site: SiteId): string {
  const { title, content } = sites[site]
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><style>${fixtureCss}</style></head><body>${content}</body></html>`
}
