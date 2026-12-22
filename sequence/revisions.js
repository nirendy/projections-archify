;(() => {
  const bar = document.getElementById('revision-bar'),
    panel = document.getElementById('revision-snapshot')
  bar.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const { view, targetId } = button.dataset
    document
      .querySelector('[data-review-focus]')
      ?.removeAttribute('data-review-focus')
    if (view) {
      for (const other of bar.querySelectorAll('[data-view]'))
        other.setAttribute('aria-pressed', String(button === other))
      panel.hidden = view === 'changes'
      document.body.toggleAttribute('data-snapshot', !panel.hidden)
      panel.replaceChildren()
      if (!panel.hidden)
        panel.append(
          document.getElementById('revision-' + view).content.cloneNode(true),
        )
    } else {
      const mark = Array.from(
        document.querySelectorAll('.diagram-container [data-change]'),
      ).find(
        (el) =>
          el.dataset.edgeId === targetId || el.dataset.nodeId === targetId,
      )
      mark?.setAttribute('data-review-focus', '')
      mark?.scrollIntoView({ block: 'center', inline: 'center' })
    }
  })
})()
