import { rendererConfig } from '@githubnext/projections-sdk/vite'
export default rendererConfig({
  entry: 'renderer.mjs',
  name: 'archify-sequence',
  title: 'Archify sequence',
  handles: [],
  comparisonModes: ['side-by-side', 'swipe'],
})
