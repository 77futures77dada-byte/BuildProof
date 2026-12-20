import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { META_PAGES, pageHtml } from './scripts/lib/meta-pages.mjs'

/**
 * dist/meta/<page>.html: the built index.html with that page's lang and link
 * preview (scripts/lib/meta-pages.mjs). vercel.json rewrites /en, /ru, /w and /c
 * to these copies; index.html itself is the Estonian page.
 */
function metaPages(): Plugin {
  return {
    name: 'buildproof-meta-pages',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (!index || index.type !== 'asset') throw new Error('meta-pages: index.html is not in the bundle')
      const html = String(index.source)
      for (const [name, page] of Object.entries(META_PAGES)) {
        if (name === 'et') continue
        this.emitFile({ type: 'asset', fileName: `meta/${name}.html`, source: pageHtml(html, page) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), metaPages()],
})
