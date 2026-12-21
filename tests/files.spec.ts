import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strToU8, zipSync } from 'fflate'
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.click('#skipGuide')
  await expect(page.locator('body')).toHaveAttribute('data-samples', '30', { timeout: 15000 })
})
async function download(page: Page) {
  const pending = page.waitForEvent('download')
  await page.click('#saveWav')
  const dl = await pending
  const bytes = await readFile(await dl.path())
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
  expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8)
  expect(bytes.readUInt16LE(22)).toBe(2)
  expect(bytes.readUInt32LE(24)).toBe(44100)
  expect(bytes.toString('ascii', 36, 40)).toBe('data')
  expect(bytes.readUInt32LE(40)).toBe(bytes.length - 44)
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2)
  expect(pcm.some((v) => Math.abs(v) > 1000)).toBe(true)
  return { pcm, name: dl.suggestedFilename() }
}
test('ZIP import, refresh, deduplication, persistent playback and multi-block WAV', async ({
  page,
}) => {
  const raw = JSON.stringify({
    format: 'pianora-1',
    id: 'solo',
    title: '练习 <b>一</b>',
    author: '琴师',
    kind: '练习',
    notes: [
      [60, 0, 1200],
      [64, 14500, 15400],
    ],
    length: 15500,
  })
  const pack = {
    name: 'test.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'solo.json': strToU8(raw) })),
  }
  await page.click('#library')
  const count = await page.locator('.song').count()
  await page.setInputFiles('#packFile', pack)
  await expect(page.locator('#packMessage')).toContainText('新增 1 首')
  await page.setInputFiles('#packFile', pack)
  await expect(page.locator('#packMessage')).toContainText('新增 0 首')
  await page.click('#reloadPack')
  await expect(page.locator('.song')).toHaveCount(count + 1)
  await page.fill('#search', '琴师')
  await expect(page.locator('.song')).toContainText('<b>一</b>')
  await page.click('.song')
  await page.reload()
  await expect(page.locator('h1')).toHaveText('练习 <b>一</b>')
  await page.click('#play')
  await expect(page.locator('#n60')).toHaveClass(/down/)
  await page.click('#library')
  await page.fill('#search', '琴师')
  await page.click('.audioExport')
  const { pcm } = await download(page)
  expect(pcm.length / 88200).toBeCloseTo(17.85)
  expect(pcm.subarray(15 * 88200, 15.2 * 88200).some((v) => Math.abs(v) > 100)).toBe(true)
  await page.click('#back')
  await expect(page.locator('#search')).toHaveValue('琴师')
})
test('a muted performance still exports a playable WAV from creations', async ({ page }) => {
  await page.click('#mute')
  await page.click('#record')
  await page.keyboard.down('c')
  await page.waitForTimeout(250)
  await page.keyboard.up('c')
  await page.keyboard.press('Escape')
  await page.click('#works')
  await page.click('.audioExport')
  const { name } = await download(page)
  expect(name).toMatch(/^创作 .*\.wav$/)
  expect(name).not.toContain(':')
})
