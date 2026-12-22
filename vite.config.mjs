import { rendererConfig } from '@githubnext/projections-sdk/vite'
export default ({ mode }) => {
  const view = mode === 'graph' ? 'graph' : 'sequence'
  return rendererConfig({
    entry: `${view}/viewer.ts`,
    name: `archify-${view}`,
    title: `Archify ${view}`,
    handles: [],
    comparisonModes: ['diff', 'side-by-side', 'swipe'],
  })
}
