import catalog from '../.cache/archify/archify/locales/en.json' with { type: 'json' }

// SVG compilation is synchronous. The CLI, network access and diagnostic repair
// are deliberately unavailable in a sandboxed renderer.
export class AsyncLocalStorage {
  #value
  getStore() {
    return this.#value
  }
  run(value, fn) {
    const previous = this.#value
    this.#value = value
    try {
      return fn()
    } finally {
      this.#value = previous
    }
  }
}
export const fileURLToPath = (url) => url
export const sameEntry = () => ({ status: 'different' })
export const BRAND_MARKS = []

export function unavailable() {
  throw Error('Archify requested a server-only operation from the SVG renderer')
}
export {
  unavailable as loadDiagramWithBrandMarks,
  unavailable as validateSchema,
  unavailable as createHash,
  unavailable as loadDiagram,
  unavailable as renderDiagramHtml,
  unavailable as writeDiagram,
  unavailable as checkRenderOutputHtml,
}
export default {
  readFileSync(url) {
    switch (url.pathname) {
      case '/locales/manifest.json':
        return JSON.stringify({ catalogs: [{ locale: 'en', file: 'en.json' }] })
      case '/locales/en.json':
        return JSON.stringify(catalog)
      default:
        return unavailable()
    }
  },
}
