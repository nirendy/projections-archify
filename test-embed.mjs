// Usage: CHROME=/path/to/chrome node test-embed.mjs artifact.html [...]
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const files = process.argv.slice(2)
assert(files.length, 'Provide one or more graph-review HTML artifacts')
const browser = await chromium.launch({ executablePath: process.env.CHROME })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  for (const file of files) {
    const html = readFileSync(file, 'utf8')
    // Keep all markup local, but give the sandbox a real parent origin.
    await page.route('https://artifact.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: route.request().url().endsWith('/frame')
          ? `<!doctype html><body><div id="outer-host"></div>${html}</body>`
          : '<iframe src="/frame" width="1100" height="820" sandbox="allow-scripts"></iframe>',
      }),
    )
    await page.goto('https://artifact.test/')
    const f = page.frameLocator('iframe')
    for (const mode of ['changes', 'before', 'after']) {
      await f.locator(`[data-view=${mode}]`).click()
      const svg = f.locator('main svg').first()
      await svg.waitFor()
      const result = await svg.evaluate((el) => ({
        host: !!document.querySelector('#outer-host'),
        grid: getComputedStyle(el.querySelector('.c-grid')).fill,
        font: getComputedStyle(document.querySelector('article')).fontFamily,
        nodes: el.querySelectorAll('[data-node-id]').length,
      }))
      if (file.endsWith('heft-protocol.html'))
        assert(
          (await svg.boundingBox()).height < 650,
          'Protocol should fit the frame',
        )
      assert(result.host, 'Mounting cleared the host body')
      assert.equal(
        result.grid,
        'none',
        'Unstyled SVG grid renders as black triangles',
      )
      assert.match(result.font, /system-ui/)
      assert(result.nodes > 0)
      if (file.endsWith('heft-protocol.html'))
        assert(result.nodes > 1, 'Expected connected participants')
    }
    await page.unrouteAll()
    assert.deepEqual(errors, [])
    console.log('Pass:', file)
  }
} finally {
  await browser.close()
}
