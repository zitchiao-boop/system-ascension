import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { startMockOllama } from './mock-ollama.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:5174'
const OUT = process.env.SHOT_DIR ?? 'e2e/shots'
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
mkdirSync(OUT, { recursive: true })

const results = []
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`) }

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
const dismiss = async () => {
  for (let i = 0; i < 12; i++) {
    const s = page.getByText('Click or press Enter to continue')
    if (!(await s.isVisible().catch(() => false))) break
    await page.keyboard.press('Enter')
    await page.waitForTimeout(350)
  }
}

await page.goto(BASE)
await page.getByRole('button', { name: 'Start local preview' }).click()
await page.getByRole('button', { name: 'Accept' }).click({ timeout: 30000 })
await page.waitForTimeout(800)
await shot('01-onboarding-profile')
await page.getByPlaceholder('Player').fill('Player One')
await page.getByRole('button', { name: 'Continue' }).click()
await shot('02-onboarding-baselines')
await page.getByRole('button', { name: 'Continue' }).click()
await page.getByLabel('Weighted credit points so far').fill('84')
await shot('03-onboarding-campaign')
await page.getByRole('button', { name: 'Initialise the System' }).click()
await page.waitForTimeout(800)
check('awakened spectacle shows', await page.getByText('The Awakened').first().isVisible())
await dismiss()
await page.getByText('Good', { exact: false }).first().waitFor()
check('dashboard greets player', await page.getByRole('heading', { name: /Player One/ }).isVisible())
await shot('04-dashboard-before-checkin')

await page.getByRole('button', { name: 'Check in' }).click()
await page.waitForTimeout(500)
const request = page.getByRole('button', { name: 'Request missions' })
check('missions need the AI: request button shown but locked without consent', (await request.isVisible()) && (await request.isDisabled()))
check('no template missions are offered', (await page.getByRole('button', { name: 'Receive missions' }).count()) === 0)

const mock = await startMockOllama()
await page.goto(BASE + '/settings')
await page.getByLabel('Provider').selectOption('local')
await page.getByLabel('Machine address').fill('http://127.0.0.1:11499')
await page.getByRole('button', { name: 'Test connection' }).click()
check('local model connection test', await page.getByText(/Connected\. gemma4:26b-a4b-it-qat is ready/).waitFor({ timeout: 8000 }).then(() => true, () => false))
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.waitForTimeout(500)
await page.goto(BASE + '/admin')
await page.getByRole('button', { name: 'Consent' }).click()
await page.waitForTimeout(500)
await page.goto(BASE + '/')
await page.getByRole('button', { name: 'Request missions' }).click()
await page.getByText('Mock past paper under time').waitFor({ timeout: 15000 }).catch(() => undefined)
check('dashboard shows AI-written missions', await page.getByText('Mock past paper under time').isVisible())
await page.getByRole('button', { name: /as offered quests/ }).click()
await page.waitForTimeout(600)
await dismiss()
const accepts = page.getByRole('button', { name: 'Accept' })
const n = await accepts.count()
check('missions were created', n > 0, `${n} offered`)
await shot('05-dashboard-missions')
await accepts.first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: 'Resolve' }).first().click()
await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).waitFor()
const needsEvidence = await page.getByRole('dialog').getByPlaceholder(/github/).isVisible()
if (needsEvidence) await page.getByRole('dialog').getByPlaceholder(/github/).fill('github.com/me/practice/commit/abc123')
await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
await page.waitForTimeout(700)
check('quest complete spectacle', await page.getByText('[ Quest complete ]').isVisible())
await shot('06-quest-complete')
await dismiss()

await page.goto(BASE + '/missions')
await page.reload()
await page.getByRole('tab', { name: /History/ }).waitFor({ timeout: 30000 })
const hist = await page.getByRole('tab', { name: /History/ }).textContent()
check('progress survives a full reload', /1/.test(hist ?? ''), hist ?? '')

for (const [path, name] of [['/missions', 'missions'], ['/status', 'status'], ['/campaigns', 'campaigns'], ['/academic', 'academic'], ['/skills/engineer', 'skills'], ['/archive', 'archive'], ['/admin', 'admin'], ['/analytics', 'analytics'], ['/settings', 'settings']]) {
  await page.goto(BASE + path)
  await page.waitForTimeout(900)
  await shot(`10-${name}`)
}
await page.goto(BASE + '/status')
await page.waitForTimeout(600)
check('ledger records completion', await page.getByText(/Quest completed/).first().isVisible())

await page.goto(BASE + '/skills/engineer')
await page.getByRole('button', { name: /Python Fundamentals/ }).click()
await page.getByRole('button', { name: 'Begin training' }).click()
await page.waitForTimeout(500)
check('skill node starts', await page.getByRole('button', { name: /Python Fundamentals.*In progress/ }).isVisible())

await page.goto(BASE + '/admin')
await page.getByRole('button', { name: 'Request briefing' }).click()
await page.getByText('Mock past paper under time').waitFor({ timeout: 15000 }).catch(() => undefined)
check('local model briefing shows proposals', await page.getByText('Mock past paper under time').isVisible())
await page.getByRole('button', { name: /as offered quests/ }).click()
await page.waitForTimeout(700)
await dismiss()
await shot('11-admin-local-ai')
await page.goto(BASE + '/missions')
check('AI proposal became an offered quest', await page.getByText('Mock past paper under time').waitFor({ timeout: 15000 }).then(() => true, () => false))
await page.goto(BASE + '/admin')
check('briefing survives leaving the page', await page.getByText(/Briefing generated/).waitFor({ timeout: 8000 }).then(() => true, () => false))

const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
await page.setViewportSize({ width: 390, height: 844 })
for (const [path, name] of [['/', 'dashboard'], ['/missions', 'missions'], ['/status', 'status'], ['/academic', 'academic'], ['/archive', 'archive']]) {
  await page.goto(BASE + path)
  await page.waitForTimeout(800)
  check(`no horizontal overflow at 390px: ${name}`, !(await overflow()))
  await shot(`20-mobile-${name}`)
}
mock.close()

check('no console or page errors', errors.length === 0, errors.slice(0, 5).join(' | '))
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`)
await browser.close()
process.exit(results.every((r) => r.ok) ? 0 : 1)
