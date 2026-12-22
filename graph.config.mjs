import { rendererConfig } from '@githubnext/projections-sdk/vite'
export default rendererConfig({
  entry: 'graph-view.mjs',
  name: 'archify-graph',
  title: 'Archify graph',
  handles: [],
  comparisonModes: ['diff', 'side-by-side', 'swipe'],
})
