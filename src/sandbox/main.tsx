import { createRoot } from 'react-dom/client'
import { buildFontFaceCss } from '../core/fontRegistry'
import { SandboxApp } from './SandboxApp'
import '../ui.css'

const fonts = document.createElement('style')
fonts.textContent = buildFontFaceCss((path) => `/${path}`)
document.head.append(fonts)
const root = document.getElementById('root')
if (root) createRoot(root).render(<SandboxApp />)
