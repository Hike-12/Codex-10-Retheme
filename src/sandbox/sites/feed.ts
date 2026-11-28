import { iconMarkup } from '../../components/ui/iconPaths'
import portrait from '../images/portrait.jpg'
import coast from '../images/landscape.jpg'

export const feed = {
  label: 'Social & News Feed',
  hostname: 'feed.commonroom.test',
  title: 'Following',
  description: 'Commonroom',
  content: `
<header class="site-nav"><strong class="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="4" width="28" height="21" rx="5" fill="#7c3aed"/><path fill="#c4b5fd" d="M6 18l11 5-9 7z"/><circle cx="12" cy="14" r="2" fill="white"/><circle cx="20" cy="14" r="2" fill="white"/></svg> Commonroom</strong><nav><a href="#latest">Latest</a><a href="#discussion">Discussion</a></nav><button data-action="compose">New post</button></header>
<main class="site-wrap feed">
  <p class="eyebrow">YOUR FEED</p><h1 id="latest">Following</h1>
  <article class="card post"><div class="author"><img class="avatar" src="${portrait}" alt=""><div><strong>Leena Kapoor</strong><small>Architecture · 24 minutes ago</small></div></div>
    <p>Stayed on the trail after the clouds cleared. The ridge opened up for about ten minutes.</p>
    <img class="post-img" src="${coast}" alt="Mountain peaks under low clouds">
    <div class="fixture-row"><button class="fixture-icon-text" data-like aria-pressed="false">${iconMarkup('heart')} <span>128 likes</span></button><a href="#discussion">Read replies</a></div>
    <div class="thread" id="discussion"><strong>Jon Bell</strong><p>The light along that ridge is worth the wait. Which trailhead did you use?</p></div>
  </article>
  <article class="card post"><p class="eyebrow">LOCAL NEWS</p><h2>The city opens its first repair library</h2><p>Borrow hand tools, find a volunteer, or bring a small repair project on Saturdays.</p><button class="fixture-icon-text" data-like aria-pressed="false">${iconMarkup('heart')} <span>42 likes</span></button></article>
</main>
<dialog id="compose"><h2>New post</h2><form data-fixture-form><label>Post <input name="post" placeholder="What did you find today?" required></label><button type="submit">Publish</button><button data-action="close" type="button">Cancel</button><p role="status"></p></form></dialog>`,
} as const
