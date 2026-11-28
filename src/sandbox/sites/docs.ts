import { iconMarkup } from '../../components/ui/iconPaths'

export const docs = {
  label: 'Docs & Technical Blog',
  hostname: 'docs.quarry.test',
  title: 'Build a faster index',
  description: 'Quarry Docs',
  content: `
<header class="site-nav"><strong class="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#4338ca" d="M2 20 16 4l14 16-14 8z"/><path fill="#a5b4fc" d="m16 4 14 16-14 0z"/></svg> Quarry</strong><nav><a href="#getting-started">Guide</a><a href="#query">Reference</a></nav><button data-action="theme-notes">Release notes</button></header>
<div class="site-wrap docs-grid">
  <aside class="docs-nav"><small>ON THIS PAGE</small><a href="#getting-started">Getting started</a><a href="#indexing">Indexing a collection</a><a href="#query">Querying the index</a><a href="#next">What to read next</a></aside>
  <main class="docs-article">
    <p class="eyebrow">GUIDES / SEARCH</p>
    <h1>Build a faster index</h1>
    <p class="lede">Index your content once, then run ranked full-text queries from any client. This guide starts with a small collection of field notes.</p>
    <p class="byline">Quarry Engineering · 8 min read</p>
    <aside id="getting-started" class="callout">${iconMarkup('info')}<div><strong>Before you start</strong><p>You’ll need Node.js and a Quarry project with write access.</p></div></aside>
    <h2 id="indexing">Indexing a collection</h2><p>Give the collection a stable name. The fields list determines which values can appear in search results.</p>
    <pre><code><span class="syntax-comment">// Create the notes collection</span>
<span class="syntax-key">const</span> notes = <span class="syntax-key">await</span> quarry.index(<span class="syntax-string">'field-notes'</span>, {
  fields: [<span class="syntax-string">'title'</span>, <span class="syntax-string">'body'</span>],
  mode: <span class="syntax-string">'incremental'</span>,
});</code></pre>
    <h2 id="query">Querying the index</h2><p>Start with a short text query and refine the results by adding an optional filter. Each result includes the matching fields and a relevance score.</p>
    <pre><code><span class="syntax-key">const</span> results = <span class="syntax-key">await</span> notes.search(<span class="syntax-string">'observatory'</span>);</code></pre>
    <section id="next" class="card"><h2>What to read next</h2><p>Learn how to configure ranking and use filters for larger collections.</p><a class="fixture-icon-text" href="#query"><span>Explore query options</span>${iconMarkup('arrow')}</a></section>
  </main>
</div>
<dialog id="theme-notes"><h2>Release notes</h2><p>Incremental indexes now support batch inserts.</p><button data-action="close">Close</button></dialog>`,
} as const
