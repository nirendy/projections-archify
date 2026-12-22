import DOMPurify from 'dompurify'
export function mount(element: HTMLElement) {
  element.dataset.projectionsContent = ''
  const root = document.getElementById('root') ?? document.body
  root.append(element)
}
export function drawSvg(panel: HTMLElement, svg: string) {
  panel.innerHTML = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['style', 'image', 'a', 'use'],
  })
  return panel.querySelectorAll<SVGElement>('[data-node-id],[data-edge-id]')
}
