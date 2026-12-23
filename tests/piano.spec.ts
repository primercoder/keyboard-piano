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
  await page.click('#skipGuide')
  await expect(page.locator('body')).toHaveAttribute('data-samples', '30', { timeout: 15000 })
})
test('88 keys fit a compact and full desktop', async ({ page }) => {
  await expect(page.locator('.key')).toHaveCount(88)
  await expect(page.locator('.key svg')).toHaveCount(41)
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
  await k.down('ShiftLeft')
  await k.down('e')
  await expect(page.locator('#n30')).toHaveClass(/down/)
  await expect.poll(() => page.evaluate(() => (window as any).level())).toBeGreaterThan(0.002)
  await k.up('ShiftLeft')
  await k.down('g')
  await expect(page.locator('.down')).toHaveCount(2)
  await k.up('e')
  await expect(page.locator('#played')).toHaveText('C4')
  await k.down('ShiftRight')
  await k.down("'")
  await expect(page.locator('#n108')).toHaveClass(/down/)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('.down')).toHaveCount(0)
})
test('mapping changes labels, Shift, output text and persists', async ({ page }) => {
  await page.click('#mapping')
  await page.click('[data-pitch="76"]')
  await expect(page.locator('#layout button')).toHaveCount(47)
  await page.keyboard.press('Space')
  await expect(page.locator('#hint')).toContainText('空格用于启停节拍器')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('/')
  await page.click('#apply')
  await expect(page.locator('#track .tile').first().locator('svg')).toHaveCount(0)
  await expect(page.locator('#n100 svg')).toHaveCount(1)
  await page.reload()
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue(/^\/ 9 \/ /)
  await page.click('#close')
  await page.click('#follow')
  await page.keyboard.press('s')
  await expect(page.locator('#count')).toHaveText(/^1 /)
  await page.keyboard.press('/')
  await expect(page.locator('#count')).toHaveText(/^2 /)
  await page.locator('#n75').click()
  await expect(page.locator('#count')).toHaveText(/^3 /)
  await page.click('#mapping')
  await page.click('#reset')
  await page.click('#apply')
  await expect(page.locator('#n76 span')).toHaveText('L')
})
test('song search, rate, loop, pause, seek, and settings', async ({ page }) => {
  await page.click('#library')
  await page.fill('#search', '生日')
  await page.click('.song')
  await expect(page.locator('h1')).toHaveText('生日快乐')
  await page.click('#speed')
  await page.getByRole('option', { name: '2.0×' }).click()
  await page.click('#loop')
  await page.click('#play')
  await expect(page.locator('#count')).not.toHaveText(/^1 /)
  await page.click('#play')
  await expect(page.locator('.down')).toHaveCount(0)
  await page.click('[data-i="3"]')
  await expect(page.locator('#count')).toHaveText(/^4 /)
  await page.click('#sustain')
  await expect(page.locator('#shortcutHint')).toContainText('Ctrl')
  await expect(page.locator('#sustain')).toHaveAttribute('aria-pressed', 'false')
  await page.click('#labels')
  await expect(page.locator('#n60 span')).not.toBeVisible()
  await page.click('#met')
  await expect(page.locator('#shortcutHint')).toContainText('空格')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  await expect(page.locator('#shortcutHint')).toBeHidden()
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#met')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await page.click('#next')
  await expect(page.locator('h1')).toHaveText('致爱丽丝')
})
test('edit by right click, cancel, shift indicators, and unpaired high notes', async ({ page }) => {
  await page.locator('#n76').click({ button: 'right', position: { x: 6, y: 180 } })
  await expect(page.locator('#selected')).toContainText('E5')
  await page.keyboard.press('a')
  await page.click('#cancel')
  await expect(page.locator('#n76')).toContainText('L')
  await page.keyboard.down('Shift')
  await expect(page.locator('#leftShift')).toHaveClass(/engaged/)
  await page.keyboard.up('Shift')
  await expect(page.locator('#leftShift')).not.toHaveClass(/engaged/)
  await page.keyboard.down('\\')
  await expect(page.locator('#played')).toHaveText('E6')
})

test('record and replay chord, save on Esc or toggle, rename and delete', async ({ page }) => {
  const k = page.keyboard
  await page.click('#record')
  await k.down('Shift')
  await k.down('e')
  await k.up('Shift')
  await k.down('c')
  await page.waitForTimeout(500)
  await k.up('c')
  await k.up('e')
  await k.press('Escape')
  await expect(page.locator('#record')).toHaveAttribute('aria-checked', 'false')
  await expect(page.locator('#count')).toHaveText('1 / 2')
  await page.reload()
  await page.click('#works')
  await page.click('[aria-label="重命名"]')
  await page.fill('[aria-label="作品名称"]', '晚风 <em>')
  await page.keyboard.press('Enter')
  await page.click('.work .song')
  await expect(page.locator('h1')).toHaveText('晚风 <em>')
  await expect(page.locator('.down')).toHaveCount(2)
  await expect(page.locator('.down')).toHaveCount(0)
  await page.click('#record')
  await k.down('/')
  await page.click('#record')
  await k.up('/')
  await page.click('#works')
  await expect(page.locator('.work')).toHaveCount(2)
  await page.locator('[aria-label="删除"]').first().click()
  await page.getByText('确认删除').click()
  await expect(page.locator('.work')).toHaveCount(1)
  await page.click('#close')
  await page.click('#record')
  await k.press('Escape')
  await page.click('#works')
  await expect(page.locator('.work')).toHaveCount(1)
})
test('inline BPM, control shortcuts and persistent theme', async ({ page }) => {
  await page.click('#theme')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  await expect(page.locator('.key.down')).toHaveCount(0)
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'true')
  await page.fill('#tempo', '120')
  await page.keyboard.press('Enter')
  await page.click('#faster')
  await expect(page.locator('#tempo')).toHaveValue('121')
  await page.keyboard.press('Space')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('#tempo')).toHaveValue('121')
})
test('browsing is independent of playback and resumes following after release', async ({
  page,
}) => {
  await page.click('#library')
  await page.getByText('月光奏鸣曲 · 第三乐章').click()
  const bar = page.locator('#scrollScore')
  const box = (await bar.boundingBox())!
  const value = async () => Number(await bar.inputValue())
  const at = (pct: number) => page.mouse.click(box.x + box.width * pct, box.y + 6)
  const seek = page.locator('#seek')
  const current = page.locator('#track .current').last()
  await expect(bar).toHaveCSS('cursor', 'default')
  await at(0.6)
  expect(await value()).toBeGreaterThan(2400)
  const initial = await value()
  await expect(seek).toHaveValue('0')
  await expect(page.locator('#count')).toHaveText(/^1 /)
  await page.waitForTimeout(3200)
  expect(await value()).toEqual(initial)
  await page.locator('#track').hover()
  await page.mouse.wheel(0, -450)
  await expect.poll(value).toBeLessThan(initial - 4)
  await expect(seek).toHaveValue('0')
  await page.click('#play')
  await at(0.75)
  const manual = await value()
  await page.waitForTimeout(1100)
  expect(await value()).toBe(manual)
  expect(Number(await seek.inputValue())).toBeGreaterThan(600)
  expect(Number(await seek.inputValue())).toBeLessThan(3000)
  await expect.poll(value, { timeout: 5000 }).toBeLessThan(120)
  await expect(current).toBeInViewport()
  await page.click('#play')
  const index = await current.getAttribute('data-i')
  const time = await seek.inputValue()
  const track = (await page.locator('#track').boundingBox())!
  await page.mouse.move(track.x + 350, track.y + 24)
  await page.mouse.down()
  await page.mouse.move(track.x + 333, track.y + 24, { steps: 5 })
  const left = () => page.locator('#track').evaluate((el) => el.scrollLeft)
  const before = await left()
  await page.mouse.move(track.x + 327, track.y + 24)
  await page.mouse.up()
  expect((await left()) - before).toBeCloseTo(6, 0)
  await expect(current).toHaveAttribute('data-i', index!)
  await expect(seek).toHaveValue(time)
})

test('blur releases live controls but playback continues without animation frames', async ({
  page,
}) => {
  for (const work of [false, true]) {
    if (work) {
      await page.click('#record')
      await page.keyboard.press('a')
      await page.waitForTimeout(450)
      await page.keyboard.down('s')
      await page.waitForTimeout(950)
      await page.keyboard.up('s')
      await page.keyboard.press('Escape')
      await page.click('#works')
      await page.click('#myList .song')
    } else await page.click('#play')
    await page.keyboard.down('Control')
    await page.keyboard.down('Shift')
    await page.keyboard.down('c')
    await page.evaluate(() => {
      const raf = window.requestAnimationFrame
      window.requestAnimationFrame = () => 0
      window.dispatchEvent(new Event('blur'))
      setTimeout(() => (window.requestAnimationFrame = raf), 630)
    })
    await page.waitForTimeout(780)
    expect(Number(await page.inputValue('#seek'))).toBeGreaterThan(600)
    await expect(page.locator('#play')).toHaveAttribute('aria-label', '暂停')
    await expect(page.locator('#sustain')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#leftShift')).not.toHaveClass(/engaged/)
    await expect.poll(() => page.evaluate(() => (window as any).level())).toBeGreaterThan(0.0001)
    await page.keyboard.up('c')
    await page.keyboard.up('Shift')
    await page.keyboard.up('Control')
    await page.click('#play')
  }
})
test('tone and speed popovers support keyboard, escape and click outside', async ({ page }) => {
  await page.click('#preset')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('#preset')).toHaveText('柔和钢琴')
  await page.click('#speed')
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  await expect(page.locator('#speed')).toHaveText('1.0×')
  await page.click('#speed')
  await page.click('h1')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('#preset')).toHaveText('柔和钢琴')
})

test('pitch hints persist independently of key mapping labels and stay aligned on resize', async ({
  page,
}) => {
  const hints = page.getByRole('switch', { name: '音名提示' })
  await expect(page.locator('.pitch:visible')).toHaveCount(0)
  await hints.click()
  await expect(page.locator('.pitch:visible')).toHaveCount(88)
  await expect(page.locator('#n60 .pitch')).toHaveText('C4')
  await expect(page.locator('#n61 .pitch')).toHaveText('C♯4')
  await page.click('#labels')
  await page.reload()
  await expect(hints).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('#n60 span')).not.toBeVisible()
  await expect(page.locator('.pitch:visible')).toHaveCount(88)
  await page.click('#labels')
  for (const [width, height] of [
    [1360, 860],
    [920, 650],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('#record')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.legend')).toBeInViewport({ ratio: 1 })
    const clipped = await page.locator('.pitch').evaluateAll((els) =>
      els
        .filter((el) => {
          const p = el.getBoundingClientRect(),
            key = el.parentElement!.getBoundingClientRect()
          const legend = el.nextElementSibling!.getBoundingClientRect()
          const frame = document.querySelector('.case')!.getBoundingClientRect()
          return (
            p.left < key.left - 1 ||
            p.right > key.right + 1 ||
            p.top < frame.top ||
            p.bottom >= legend.top
          )
        })
        .map((el) => el.textContent),
    )
    expect(clipped).toEqual([])
  }
  await hints.click()
  await expect(page.locator('.pitch:visible')).toHaveCount(0)
  await expect(page.locator('#n60 span')).toBeVisible()
})

test('Ctrl and Shift are independent, recording holds only released notes until pedal up', async ({
  page,
}) => {
  const k = page.keyboard
  const pedal = page.locator('#sustain')
  await page.click('#record')
  await k.down('Control')
  await expect(pedal).toHaveAttribute('aria-pressed', 'true')
  await k.down('ShiftLeft')
  await k.down('e')
  await expect(page.locator('#n30')).toHaveClass(/down/)
  await k.up('ShiftLeft')
  await k.up('e')
  await expect(pedal).toHaveAttribute('aria-pressed', 'true')
  await k.press('g')
  await k.press('Space')
  await k.press('ArrowRight')
  await expect(page.locator('#tempo')).toHaveValue('97')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'true')
  await k.up('Control')
  await expect(pedal).toHaveAttribute('aria-pressed', 'false')
  await k.down('ShiftRight')
  await k.down('Control')
  await k.down('l')
  await expect(page.locator('#n100')).toHaveClass(/down/)
  await k.up('Control')
  await expect(page.locator('#n100')).toHaveClass(/down/)
  await expect(page.locator('#rightShift')).toHaveClass(/engaged/)
  await k.up('l')
  await k.up('ShiftRight')
  await k.press('Escape')
  const notes = await page.evaluate(
    () => JSON.parse(localStorage.getItem('pianora.works')!)[0].notes,
  )
  expect(notes.map((n: any) => n.pitch)).toEqual([30, 60, 100])
  for (const n of notes) {
    expect(n).not.toHaveProperty('key')
    expect(n).not.toHaveProperty('shift')
  }
  expect(notes[0].ringUntil).toBeGreaterThan(notes[0].off)
  expect(notes[0].ringUntil).toBe(notes[1].ringUntil)
  expect(notes[2].ringUntil).toBeUndefined()
  await page.reload()
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
})
test('left/right Ctrl, pointer and blur release the pedal without stealing J or M', async ({
  page,
}) => {
  const pedal = page.locator('#sustain')
  const k = page.keyboard
  await pedal.hover()
  await page.mouse.down()
  await expect(pedal).toHaveAttribute('aria-pressed', 'false')
  await k.down('ControlLeft')
  await page.mouse.up()
  await expect(pedal).toHaveAttribute('aria-pressed', 'true')
  await k.down('ControlRight')
  await k.up('ControlLeft')
  await expect(pedal).toHaveAttribute('aria-pressed', 'true')
  await k.down('j')
  await k.down('m')
  await expect(page.locator('.key.down')).toHaveCount(2)
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
  await k.down('Shift')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('.key.down')).toHaveCount(0)
  await expect(pedal).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#leftShift')).not.toHaveClass(/engaged/)
})
test('arrow shortcuts repeat and clamp BPM without disturbing dialogs', async ({ page }) => {
  const tempo = page.locator('#tempo')
  const k = page.keyboard
  await k.press('ArrowLeft')
  await k.press('ArrowDown')
  await expect(tempo).toHaveValue('94')
  await k.press('ArrowRight')
  await k.press('ArrowUp')
  await expect(tempo).toHaveValue('96')
  await tempo.fill('219')
  await k.press('Enter')
  await k.down('ArrowUp')
  await k.down('ArrowUp')
  await k.up('ArrowUp')
  await expect(tempo).toHaveValue('220')
  await tempo.fill('40')
  await k.press('Enter')
  await k.press('ArrowDown')
  await expect(tempo).toHaveValue('40')
  await page.click('#library')
  await page.fill('#search', 'A')
  await k.press('Space')
  await k.press('ArrowRight')
  await expect(page.locator('#search')).toHaveValue('A ')
  await expect(tempo).toHaveValue('40')
  await expect(page.locator('#met')).toHaveAttribute('aria-pressed', 'false')
})
test('migrates a custom space mapping on startup and ignores an old latched pedal', async ({
  page,
}) => {
  const { keys, rebind } = await import('../src/mapping')
  const old = rebind(
    { layout: 'classic', notes: [...keys.slice(0, 44), ...keys.slice(4), keys[3]] },
    60,
    'v',
  ).notes
  old[87] = ' '
  await page.evaluate((value) => {
    localStorage.setItem('pianora.mapping', JSON.stringify(value))
    localStorage.setItem('pianora.sustain', 'true')
  }, old)
  await page.reload()
  await expect(page.locator('#n60 span')).toHaveText('V')
  await expect(page.locator('#n108 span')).toHaveText('3')
  await expect(page.locator('#sustain')).toHaveAttribute('aria-pressed', 'false')
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pianora.mapping')!).notes),
  ).not.toContain(' ')
})

test('left and right Shift are independent even for chords and changing release order', async ({
  page,
}) => {
  const k = page.keyboard
  await expect(page.locator('#n60')).toHaveAttribute('title', 'C4 · G')
  await expect(page.locator('#n27')).toHaveAttribute('title', 'D♯1 · 左 Shift + A')
  await expect(page.locator('#n91')).toHaveAttribute('title', 'G6 · 右 Shift + J')
  await k.down('ShiftRight')
  await k.down('a')
  await k.down('j')
  await expect(page.locator('#played')).toHaveText('C3 G6')
  await k.down('ShiftLeft')
  await expect(page.locator('#leftShift')).toHaveClass(/engaged/)
  await expect(page.locator('#rightShift')).toHaveClass(/engaged/)
  await k.up('ShiftRight')
  await expect(page.locator('#played')).toHaveText('C3 G6')
  await expect(page.locator('#rightShift')).not.toHaveClass(/engaged/)
  await k.up('a')
  await k.up('j')
  await k.down('a')
  await k.down('j')
  await expect(page.locator('#played')).toHaveText('D♯1 G4')
  await k.up('a')
  await k.up('j')
  await k.down('ControlLeft')
  await k.down('ShiftRight')
  await page.click('#record')
  await k.down('a')
  await k.down('j')
  await expect(page.locator('#played')).toHaveText('D♯1 G6')
  await k.up('a')
  await k.up('j')
  await k.up('ShiftLeft')
  await k.press('g')
  await k.press('j')
  await k.up('ShiftRight')
  await k.up('ControlLeft')
  await k.press('Escape')
  const events = await page.evaluate(
    () => JSON.parse(localStorage.getItem('pianora.works')!)[0].notes,
  )
  expect(events.map((e: any) => e.pitch)).toEqual([27, 91, 60, 91])
  expect(events.every((e: any) => e.ringUntil >= e.off)).toBe(true)
  await page.click('#full')
  await expect(page.locator('#sequence')).toHaveValue('LShift+a RShift+j g RShift+j')
})

for (const source of ['library', 'works'])
  test(
    source + ' keeps playing through navigation, help, score and remapping',
    async ({ page }) => {
      test.setTimeout(40000)
      if (source === 'works') {
        await page.evaluate(() =>
          localStorage.setItem(
            'pianora.works',
            JSON.stringify([
              {
                created: 1,
                title: '长音测试',
                kind: '原创',
                author: '测试',
                length: 30000,
                notes: Array.from({ length: 60 }, (_, i) => ({
                  pitch: 60 + (i % 2),
                  at: i * 500,
                  off: i * 500 + 460,
                })),
              },
            ]),
          ),
        )
        await page.reload()
        await page.click('#works')
        await page.click('#myList .song')
      } else await page.click('#play')
      const current = async () => Number(await page.inputValue('#seek'))
      const title = await page.textContent('h1')
      for (const id of ['library', 'works', 'mapping', 'help', 'full']) {
        const before = await current()
        await page.click('#' + id)
        await expect(page.locator('dialog[open]')).toBeVisible()
        if (id === 'library') {
          await page.fill('#search', '月光')
          await page.click('#reloadPack')
          await expect(page.locator('#packMessage')).toContainText('已刷新曲库')
        }
        if (id === 'mapping') await page.keyboard.press('v')
        const opened = await current()
        await expect.poll(current).toBeGreaterThan(opened + 240)
        await expect
          .poll(() => page.evaluate(() => (window as any).level()))
          .toBeGreaterThan(0.0001)
        await page.click(id === 'mapping' ? '#apply' : '#close')
        await expect(page.locator('#play')).toHaveAttribute('aria-label', '暂停')
        expect(await current()).toBeGreaterThan(before + 240)
        expect(await page.textContent('h1')).toEqual(title)
      }
      await page.click('#play')
      const paused = await current()
      await page.click('#help')
      await page.click('#close')
      expect(await current()).toBe(paused)
      await expect(page.locator('#play')).toHaveAttribute('aria-label', '播放示范')
    },
  )

for (const loop of [false, true])
  test('follow restarts after the last correct pitch, playback loop ' + loop, async ({ page }) => {
    await page.click('#record')
    await page.keyboard.press('g')
    await page.waitForTimeout(120)
    await page.keyboard.press('ShiftRight+j')
    await page.keyboard.press('Escape')
    if (loop) await page.click('#loop')
    await page.click('#follow')
    for (let round = 0; round < 3; round++) {
      await expect(page.locator('#follow')).toHaveAttribute('aria-checked', 'true')
      await expect(page.locator('#count')).toHaveText('1 / 2')
      await expect(page.locator('#n60')).toHaveClass(/target/)
      await page.keyboard.press('g')
      await expect(page.locator('#n91')).toHaveClass(/target/)
      await page.keyboard.press('ShiftLeft+j')
      await expect(page.locator('#count')).toHaveText('2 / 2')
      await page.keyboard.press('ShiftRight+j')
      await expect(page.locator('#track .current')).toHaveAttribute('data-i', '0')
      await expect(page.locator('#play')).toHaveAttribute('aria-label', '播放示范')
      await expect(page.locator('#seek')).toHaveValue('0')
    }
    await page.click('#follow')
    await expect(page.locator('.target')).toHaveCount(0)
    await expect(page.locator('#follow')).toHaveAttribute('aria-checked', 'false')
  })

test('Auld Lang Syne lights all five notes across both lanes during playback', async ({ page }) => {
  await page.click('#library')
  await page.getByText('友谊地久天长 · Auld Lang Syne').click()
  await expect(page.locator('#track .current')).toHaveCount(3)
  await page.click('#play')
  await page.click('#full')
  await expect(page.locator('#track .current')).toHaveCount(5)
  await expect(page.locator('#sheet .current')).toHaveCount(5)
  await expect(page.locator('#track .current[data-lane=low]')).toHaveCount(2)
  await expect(page.locator('#track .current')).toHaveCount(1)
})
