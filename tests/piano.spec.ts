import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    // Tap the final output without changing the path to the speakers.
    AudioNode.prototype.connect = function (dest: any, ...args: any[]) {
      if (dest instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser()
        Reflect.apply(connect, this, [meter])
        ;(window as any).level = () => {
          const data = new Float32Array(meter.fftSize)
          meter.getFloatTimeDomainData(data)
          return Math.max(...data)
        }
      }
      return Reflect.apply(connect, this, [dest, ...args])
    } as typeof connect
  })
  await page.goto('/')
  await expect(page.locator('body')).toHaveAttribute('data-samples', '30')
})
test('88 keys fit a compact and full desktop', async ({ page }) => {
  await expect(page.locator('.key')).toHaveCount(88)
  await expect(page.locator('.key svg')).toHaveCount(40)
  for (const [width, height] of [
    [1360, 860],
    [920, 650],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.legend')).toBeInViewport({ ratio: 1 })
    expect(
      await page
        .locator('#track')
        .evaluate(
          (el) =>
            el.children[1].getBoundingClientRect().left -
            el.children[0].getBoundingClientRect().right,
        ),
    ).toBeGreaterThan(0)
  }
})
test('real sample output, chord, hold shift, release in either order, and blur', async ({
  page,
}) => {
  const k = page.keyboard
  await k.down('Shift')
  await k.down('e')
  await expect(page.locator('#n76')).toHaveClass(/down/)
  await expect.poll(() => page.evaluate(() => (window as any).level())).toBeGreaterThan(0.002)
  await k.up('Shift')
  await k.down('c')
  await expect(page.locator('.down')).toHaveCount(2)
  await k.up('e')
  await expect(page.locator('#played')).toHaveText('C4')
  await k.down('Space')
  await expect(page.locator('#n108')).toHaveClass(/down/)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('.down')).toHaveCount(0)
})
test('mapping changes labels, Shift, output text and persists', async ({ page }) => {
  await page.click('#mapping')
  await page.click('[data-pitch="36"]')
  await page.keyboard.press('Space')
  await page.click('#apply')
  await expect(page.locator('#track .tile').first().locator('svg')).toHaveCount(0)
  await expect(page.locator('#n108 svg')).toHaveCount(1)
  await page.reload()
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue(/^e Shift\+w e /)
  await page.click('#close')
  await page.click('#follow')
  await page.keyboard.press('s')
  await expect(page.locator('#count')).toHaveText(/^1 /)
  await page.keyboard.press('e')
  await expect(page.locator('#count')).toHaveText(/^2 /)
  await page.locator('#n75').click()
  await expect(page.locator('#count')).toHaveText(/^3 /)
  await page.click('#mapping')
  await page.click('#reset')
  await page.click('#apply')
  await expect(page.locator('#n76 svg')).toHaveCount(1)
})
test('song search, rate, loop, pause, seek, and settings', async ({ page }) => {
  await page.click('#library')
  await page.fill('#search', '生日')
  await page.click('.song')
  await expect(page.locator('h1')).toHaveText('生日快乐')
  await page.selectOption('#speed', '2')
  await page.click('#loop')
  await page.click('#play')
  await expect(page.locator('#count')).not.toHaveText(/^1 /)
  await page.click('#play')
  await expect(page.locator('.down')).toHaveCount(0)
  await page.click('[data-i="3"]')
  await expect(page.locator('#count')).toHaveText(/^4 /)
  await page.click('#sustain')
  await page.click('#labels')
  await expect(page.locator('#n60 span')).not.toBeVisible()
  await page.click('#met')
  await page.click('#startMet')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#met')
  await page.click('#next')
  await expect(page.locator('h1')).toHaveText('致爱丽丝')
})
test('edit by right click, cancel, shift indicators, and unpaired high notes', async ({ page }) => {
  await page.locator('#n76').click({ button: 'right', position: { x: 6, y: 180 } })
  await expect(page.locator('#selected')).toContainText('E5')
  await page.keyboard.press('a')
  await page.click('#cancel')
  await expect(page.locator('#n76')).toContainText('E')
  await page.keyboard.down('Shift')
  await expect(page.locator('#high')).toHaveClass(/shift/)
  await page.keyboard.up('Shift')
  await expect(page.locator('#high')).not.toHaveClass(/shift/)
  await page.keyboard.down('/')
  await expect(page.locator('#played')).toHaveText('B7')
})
