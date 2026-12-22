import { test, expect, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.click('#skipGuide')
  await expect(page.locator('body')).toHaveAttribute('data-samples', '30', { timeout: 15000 })
})
async function editCurrent(page: Page, key: string) {
  await page.click('#sheetMapping')
  await page.keyboard.press(key)
  await page.click('#apply')
}
test('rebind on open built-in score refreshes every occurrence, Shift, copy and follow target', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.click('#follow')
  await page.click('#full')
  const original = await page.inputValue('#sequence')
  expect(original).toMatch(/^l 9 l /)
  const changed = original
    .split(' ')
    .map((token) => (token === 'l' ? '9' : token === '9' ? 'l' : token))
    .join(' ')
  await editCurrent(page, '9')
  await expect(page.locator('#sequence')).toHaveValue(changed)
  await expect(page.locator('#sheet .tile b').first()).toHaveText('9')
  await expect(page.locator('#sheet .tile small').first()).toHaveText('E5')
  await expect(page.locator('#sheet .tile b').nth(1)).toHaveText('L')
  await page.click('#copyAll')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(changed)
  await page.click('#close')
  await expect(page.locator('#track .current b')).toHaveText('9')
  await expect(page.locator('#n76')).toHaveClass(/target/)
  await page.keyboard.press('9')
  await expect(page.locator('#n75')).toHaveClass(/target/)
})
test('long score retains the page and timeline position when remapped', async ({ page }) => {
  await page.click('#library')
  await page.fill('#search', '第三乐章')
  await page.click('.song')
  await page.locator('#track [data-i="4"]').click()
  const pos = await page.inputValue('#seek')
  await page.click('#full')
  await page.click('#nextPage')
  const oldText = await page.inputValue('#sequence')
  const oldPage = await page.textContent('#pageNum')
  const first = page.locator('#sheet [data-i="120"] b')
  const chosen = (await first.textContent()) === 'J' ? 'k' : 'j'
  await editCurrent(page, chosen)
  await expect(first).toHaveText(chosen.toUpperCase())
  await expect(page.locator('#pageNum')).toHaveText(oldPage!)
  await expect(page.locator('#sequence')).not.toHaveValue(oldText)
  await page.click('#close')
  await expect(page.locator('#seek')).toHaveValue(pos)
})
test('imported score remaps in place, retaining pitch, timeline and playback', async ({ page }) => {
  const raw = JSON.stringify({
    format: 'pianora-1',
    id: 'test',
    author: '测试',
    title: '换键练习',
    kind: '练习',
    length: 2800,
    notes: [
      [60, 0, 1100, 80, 1200],
      [62, 1300, 1600],
      [60, 1650, 2500],
    ],
  })
  await page.click('#library')
  await page.setInputFiles('#packFile', {
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(raw),
  })
  await page.locator('.song').filter({ hasText: '换键练习' }).click()
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('g b g')
  await editCurrent(page, 'b')
  await expect(page.locator('#sequence')).toHaveValue('b g b')
  await page.click('#close')
  await expect(page.locator('#track .tile b')).toHaveText(['B', 'G', 'B'])
  await page.click('#play')
  await expect(page.locator('#n60')).toHaveClass(/down/)
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pianora.library.v1')!)),
  ).toEqual([raw])
})
test('new and legacy takes only persist pitch events and follow current bindings', async ({
  page,
}) => {
  await page.click('#record')
  await page.keyboard.down('Control')
  await page.keyboard.press('ShiftRight+l')
  await page.keyboard.press('g')
  await page.keyboard.up('Control')
  await page.keyboard.press('Escape')
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('pianora.works')!))
  const pieces = await stored()
  expect(pieces[0].notes.map((n: any) => n.pitch)).toEqual([100, 60])
  for (const n of pieces[0].notes)
    expect(Object.keys(n).sort()).toEqual(['at', 'off', 'pitch', 'ringUntil'])
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('RShift+l g')
  await editCurrent(page, '9')
  await expect(page.locator('#sequence')).toHaveValue('RShift+9 g')
  expect(await stored()).toEqual(pieces)
  await page.evaluate((list) => {
    Object.assign(list[0].notes[0], { key: 'a', shift: false })
    localStorage.setItem('pianora.works', JSON.stringify(list))
  }, pieces)
  await page.reload()
  await page.click('#works')
  await page.click('.work .song')
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('RShift+9 g')
  expect(await stored()).toEqual(pieces)
})

test('changing hands updates side markers on an open score and on the physical keyboard', async ({
  page,
}) => {
  await page.click('#record')
  await page.keyboard.press('ShiftLeft+a')
  await page.keyboard.press('ShiftRight+j')
  await page.keyboard.press('Escape')
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('LShift+a RShift+j')
  await editCurrent(page, 'j')
  await expect(page.locator('#sequence')).toHaveValue('RShift+j LShift+a')
  await expect(page.locator('#sheet [data-i="0"]')).toHaveAttribute('title', /右 Shift \+ J/)
  await page.click('#close')
  await page.reload()
  await expect(page.locator('#n27')).toHaveAttribute('title', /右 Shift \+ J/)
  await page.keyboard.down('ShiftRight')
  await page.keyboard.down('j')
  await expect(page.locator('#n27')).toHaveClass(/down/)
  await page.keyboard.up('j')
  await page.keyboard.up('ShiftRight')
})

test('previous custom layout stays playable until the user resets it', async ({ page }) => {
  const { keys } = await import('../src/mapping')
  const old = [...keys.slice(0, 44), ...keys.slice(4), keys[3]]
  ;[old[0], old[1]] = [old[1], old[0]]
  await page.evaluate((raw) => localStorage.setItem('pianora.mapping', JSON.stringify(raw)), old)
  await page.reload()
  await expect(page.locator('#n60 span')).toHaveText('C')
  for (const modifier of ['ShiftLeft', 'ShiftRight']) {
    await page.keyboard.down(modifier)
    await page.keyboard.down('e')
    await expect(page.locator('#n76')).toHaveClass(/down/)
    await page.keyboard.up('e')
    await page.keyboard.up(modifier)
  }
  await page.click('#mapping')
  await expect(page.locator('#hint')).toContainText('经典')
  await page.click('#reset')
  await page.click('#apply')
  await page.reload()
  await expect(page.locator('#n60 span')).toHaveText('G')
  await expect(page.locator('#leftShift')).toBeVisible()
})
test('two lanes share a clock and follow waits for both hands in either order', async ({
  page,
}) => {
  await page.click('#library')
  await page.setInputFiles('#packFile', {
    name: 'duet.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'pianora-1',
        id: 'duet',
        title: '双手练习',
        kind: '练习',
        author: '测试',
        length: 2000,
        notes: [
          [48, 0, 200],
          [60, 0, 210],
          [52, 500, 720],
          [64, 550, 780],
          [67, 1000, 1320],
        ],
      }),
    ),
  })
  await page.locator('.song').filter({ hasText: '双手练习' }).click()
  await page.click('#follow')
  await page.click('#full')
  for (const root of ['#track', '#sheet']) {
    const [a, b, c, d, e] = await page
      .locator(root + ' .tile')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(a.left).toBe(b.left)
    expect(a.top).toBeGreaterThan(b.top)
    expect(c.left).toBeGreaterThan(a.right)
    expect(d.left).toBeGreaterThan(c.left)
    expect(d.left).toBeLessThan(c.right)
    expect(e.left).toBeGreaterThan(d.right)
    await expect(page.locator(root + ' .current')).toHaveCount(2)
  }
  await page.click('#close')
  const targets = () => page.locator('.target').evaluateAll((els) => els.map((el) => el.id))
  expect(await targets()).toEqual(['n48', 'n60'])
  await page.keyboard.press('g')
  await page.click('#n67')
  expect(await targets()).toEqual(['n48'])
  await page.click('#n48')
  expect(await targets()).toEqual(['n52', 'n64'])
  await page.click('#n52')
  expect(await targets()).toEqual(['n64'])
  await page.click('#n64')
  expect(await targets()).toEqual(['n67'])
  await page.click('#n67')
  expect(await targets()).toEqual(['n48', 'n60'])
})

test('full score keeps a two-hand prompt on one line across the page boundary', async ({
  page,
}) => {
  const notes = Array.from({ length: 119 }, (_, i) => [60, 200 * i, 200 * i + 110])
  notes.push([48, 23800, 23900], [64, 23850, 23950], [67, 24000, 24100])
  await page.click('#library')
  await page.setInputFiles('#packFile', {
    name: 'pages.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'pianora-1',
        id: 'pages',
        title: '跨页练习',
        kind: '练习',
        author: '测试',
        length: 24500,
        notes,
      }),
    ),
  })
  await page.locator('.song').filter({ hasText: '跨页练习' }).click()
  await page.click('#follow')
  await page.click('#full')
  await expect(page.locator('#sheet .staff:has([data-i="119"]) [data-i="120"]')).toHaveCount(1)
  await page.click('#sheet [data-i="120"]')
  await expect(page.locator('#track .current')).toHaveCount(2)
  await expect(page.locator('#track [data-i="119"]')).toBeInViewport()
  await page.click('#full')
  await page.click('#nextPage')
  await expect(page.locator('#sheet .tile')).toHaveCount(1)
})
