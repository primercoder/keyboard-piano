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
  expect(original).toMatch(/^Shift\+e Shift\+w Shift\+e /)
  const changed = original
    .split(' ')
    .map((token) => (token === 'Shift+e' ? 'Shift+w' : token === 'Shift+w' ? 'Shift+e' : token))
    .join(' ')
  await editCurrent(page, 'w')
  await expect(page.locator('#sequence')).toHaveValue(changed)
  await expect(page.locator('#sheet .tile b').first()).toHaveText('W')
  await expect(page.locator('#sheet .tile small').first()).toHaveText('E5')
  await expect(page.locator('#sheet .tile b').nth(1)).toHaveText('E')
  await page.click('#copyAll')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(changed)
  await page.click('#close')
  await expect(page.locator('#track .current b')).toHaveText('W')
  await expect(page.locator('#n76')).toHaveClass(/target/)
  await page.keyboard.press('Shift+w')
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
  await expect(page.locator('#sequence')).toHaveValue('c b c')
  await editCurrent(page, 'b')
  await expect(page.locator('#sequence')).toHaveValue('b c b')
  await page.click('#close')
  await expect(page.locator('#track .tile b')).toHaveText(['B', 'C', 'B'])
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
  await page.keyboard.press('Shift+e')
  await page.keyboard.press('c')
  await page.keyboard.up('Control')
  await page.keyboard.press('Escape')
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('pianora.works')!))
  const pieces = await stored()
  expect(pieces[0].notes.map((n: any) => n.pitch)).toEqual([76, 60])
  for (const n of pieces[0].notes)
    expect(Object.keys(n).sort()).toEqual(['at', 'off', 'pitch', 'ringUntil'])
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('Shift+e c')
  await editCurrent(page, 'w')
  await expect(page.locator('#sequence')).toHaveValue('Shift+w c')
  expect(await stored()).toEqual(pieces)
  await page.evaluate((list) => {
    Object.assign(list[0].notes[0], { key: 'a', shift: false })
    localStorage.setItem('pianora.works', JSON.stringify(list))
  }, pieces)
  await page.reload()
  await page.click('#works')
  await page.click('.work .song')
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('Shift+w c')
  expect(await stored()).toEqual(pieces)
})
