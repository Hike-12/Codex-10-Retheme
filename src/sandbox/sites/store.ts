import { iconMarkup } from '../../components/ui/iconPaths'
import chair from '../images/chair.jpg'
import lamp from '../images/lamp.jpg'
import bag from '../images/bag.jpg'

const products = [
  { name: 'Form Chair', image: chair, alt: 'Modern chair with a curved seat', type: 'Home', price: 180 },
  { name: 'Arc Desk Lamp', image: lamp, alt: 'Desk lamp photographed in an interior', type: 'Home', price: 84 },
  { name: 'Transit Pack', image: bag, alt: 'Everyday backpack', type: 'Travel', price: 96 },
]

export const store = {
  label: 'E-Commerce Storefront',
  hostname: 'shop.fieldwork.test',
  title: 'Objects for everyday use',
  description: 'Fieldwork Supply',
  content: `
<header class="site-nav"><strong class="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#c2410c" d="M3 8h26v20H3z"/><path fill="none" stroke="#ffc78b" stroke-width="3" d="M11 12V7a5 5 0 0 1 10 0v5"/></svg> Fieldwork</strong><nav><a href="#collection">Shop</a><a href="#shipping">Shipping</a></nav><button data-action="cart">Cart (<span data-cart-count>0</span>)</button></header>
<main class="site-wrap">
  <p class="eyebrow">FIELDWORK SUPPLY / COLLECTION 04</p><h1>Objects for everyday use</h1>
  <p class="lede">Useful pieces for the room you work in and the things you carry out of it.</p>
  <div class="store-tools" id="collection"><label>Category <select data-filter><option>All</option><option>Home</option><option>Travel</option></select></label><span>3 products</span></div>
  <div class="products">${products.map((item) => `<article class="card product" data-category="${item.type}">
    <img src="${item.image}" alt="${item.alt}"><div><p class="badge">${item.type}</p><h2>${item.name}</h2><p><strong>$${item.price}.00</strong></p>
    <button data-add="${item.name}" data-price="${item.price}">Add to cart</button></div></article>`).join('')}</div>
  <p id="shipping" class="card" style="margin-top:16px">Standard shipping is free on orders over $120.</p>
</main>
<dialog id="cart"><div class="fixture-row"><h2>Your cart</h2><button type="button" data-action="close" aria-label="Close cart">${iconMarkup('close')}</button></div>
  <div data-cart-items><p>Your cart is empty.</p></div><p><strong data-cart-total>$0.00</strong></p>
  <form data-fixture-form><label>Email <input type="email" placeholder="you@example.com" required></label><button type="submit">Demo checkout</button><p role="status"></p></form>
</dialog>`,
} as const
