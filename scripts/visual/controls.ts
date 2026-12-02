/**
 * npm run check:controls [-- --no-build]
 *
 * The typing screen's controls, driven by a real keyboard and pointer on the
 * built site: every control acts on the current state, the settings row's
 * toolbar keys don't move the caret, letters typed anywhere go to the editor,
 * and the results keys (Enter, R, V) work, except where a focused button
 * takes Enter itself. Then the overlays (design system step 11): each opens
 * from its button or shortcut, keeps focus inside, hides the page behind,
 * closes on Esc and hands focus back. Prints one line per check and fails if
 * any fails. `npm run check:pages` runs it too, on a build and server it
 * shares with the CSP and accessibility checks.
 */
import { chromium, type Page } from 'playwright'
import { BASE } from './config'
import { isEntry, runAlone } from './server'
import { SESSION_COOKIE, testSession } from './session'
import { HISTORY_PATH } from './states'

const results: [string, boolean, string][] = []
/** True once `test` passes, polling for up to a second (React Aria hands focus back after a frame or two). */
async function eventually(test: () => Promise<boolean>) {
  for (let i = 0; i < 20; i++) {
    if (await test()) return true
    await new Promise((r) => setTimeout(r, 50))
  }
  return false
}
const check = (name: string, ok: boolean, detail = '') => results.push([name, ok, detail])

const snippet = (p: Page) => p.locator('.tab').first().innerText()
/** "Ln 1, Col 1": where the caret is. */
const position = (p: Page) => p.locator('.statusbar span').first().innerText()
const typed = (p: Page) => p.locator('.statusbar span').nth(1).innerText()
const pressed = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).getAttribute('aria-pressed')
const checked = (p: Page, name: string) => p.getByRole('radio', { name, exact: true }).getAttribute('aria-checked')

/** Types the snippet's next characters, from the editor's own text. */
async function typeNext(p: Page, n: number) {
  for (let i = 0; i < n; i++) {
    const t = await p.locator('.code .cur').innerText()
    await p.keyboard.press(t === '↵' ? 'Enter' : t === ' ' ? 'Space' : t)
  }
}

/** The check, on the local server already running; true if every step passed. */
export async function checkControls(): Promise<boolean> {
  results.length = 0
  const browser = await chromium.launch()
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(() => localStorage.setItem('syntype:autocomplete', 'false'))
    const p = await ctx.newPage()
    await p.goto(`${BASE}/python`)
    await p.locator('.editor').waitFor()

    // Length: the toolbar group, by pointer (focus then returns to the editor, to keep typing).
    await p.getByRole('radio', { name: 'medium', exact: true }).click()
    check('clicking medium chooses it', (await checked(p, 'medium')) === 'true')
    const mediumSnippet = await snippet(p)

    // By keyboard: Tab from the language button reaches the length group in one step.
    await p.locator('#language-button').focus()
    await p.keyboard.press('Tab')
    check('Tab from language reaches the length group', (await p.evaluate(() => document.activeElement?.getAttribute('role'))) === 'radio')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Space')
    check('→ then Space in the length group chooses long', (await checked(p, 'long')) === 'true')
    check('… and focus stays on it', (await p.evaluate(() => document.activeElement?.textContent?.trim())) === 'long')
    check('… and gives a long snippet', (await snippet(p)) !== mediumSnippet)

    // Aids: Tab reaches the group; Space switches one; arrows move between them without touching the caret.
    await p.locator('#language-button').focus()
    await p.keyboard.press('Tab')
    await p.keyboard.press('Tab')
    check('the next Tab reaches the typing aids', (await p.evaluate(() => document.activeElement?.textContent?.trim())) === 'auto-indent')
    const indentBefore = await pressed(p, 'auto-indent')
    const caret = await position(p)
    await p.keyboard.press('Space')
    check('Space switches auto-indent', (await pressed(p, 'auto-indent')) !== indentBefore)
    await p.keyboard.press('ArrowRight')
    check('→ moves to auto-close', (await p.evaluate(() => document.activeElement?.textContent?.trim())) === 'auto-close')
    check('… and the caret stays put', (await position(p)) === caret)
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('Space')

    // A letter typed while a chip is focused goes to the editor.
    await p.keyboard.press('ArrowRight')
    const count = Number((await typed(p)).split(' /')[0])
    const first = await p.locator('.code .cur').innerText()
    await p.keyboard.press(first === '↵' ? 'Enter' : first === ' ' ? 'Space' : first)
    check('a key typed on a chip types into the editor', Number((await typed(p)).split(' /')[0]) === count + 1, await typed(p))

    // New snippet keeps the language and length.
    const before = await snippet(p)
    await p.keyboard.press('Control+Enter')
    check('Ctrl+Enter gives a new snippet', (await snippet(p)) !== before)
    check('… still long', (await checked(p, 'long')) === 'true')
    check('… still Python', (await p.locator('#language-button').innerText()).includes('Python'))
    const afterShortcut = await snippet(p)
    await p.getByRole('button', { name: 'new snippet' }).click()
    check('the new snippet button works too', (await snippet(p)) !== afterShortcut)

    // Results: finish a short snippet, then the keys.
    await p.getByRole('radio', { name: 'short', exact: true }).click()
    await p.locator('.editor').click()
    while (await p.locator('.code .cur').count()) await typeNext(p, 1)
    await p.getByRole('button', { name: 'Next snippet' }).waitFor()
    check('results: Next has focus', await p.getByRole('button', { name: 'Next snippet' }).evaluate((b) => b === document.activeElement))
    await p.keyboard.press('v')
    check('results: V opens the review', (await p.getByRole('button', { name: 'Review your code' }).getAttribute('aria-pressed')) === 'true')
    const done = await snippet(p)
    await p.getByRole('button', { name: 'Retry this snippet' }).focus()
    await p.keyboard.press('Enter')
    check('results: Enter on a focused Retry retries (not next)', (await snippet(p)) === done && (await p.locator('.code .cur').count()) > 0)
    while (await p.locator('.code .cur').count()) await typeNext(p, 1)
    await p.getByRole('button', { name: 'Next snippet' }).waitFor()
    await p.keyboard.press('r')
    check('results: R retries', (await snippet(p)) === done && (await p.locator('.code .cur').count()) > 0)
    while (await p.locator('.code .cur').count()) await typeNext(p, 1)
    await p.getByRole('button', { name: 'Next snippet' }).waitFor()
    await p.keyboard.press('Enter')
    check('results: Enter goes to the next snippet', (await snippet(p)) !== done)

    // ——— Overlays ———
    const active = () =>
      p.evaluate(() => {
        const el = document.activeElement
        return { typing: !!el?.closest('[data-typing-input]'), inDialog: !!el?.closest('[role="dialog"]'), label: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '' }
      })
    /** Is the typing screen hidden from assistive tech (React Aria marks everything outside the overlay)? */
    const pageHidden = () => p.evaluate(() => !!document.querySelector('.editor')?.closest('[aria-hidden="true"], [inert]'))

    // Language picker, by its shortcut: search by alias, Enter chooses, focus back in the editor.
    await p.locator('.editor').click()
    const typedBefore = await typed(p)
    await p.keyboard.press('Control+Shift+L')
    const langDialog = p.getByRole('dialog', { name: 'Choose a language' })
    await langDialog.waitFor()
    check('language picker: Ctrl+Shift+L opens it, focus in the search box', await p.getByRole('searchbox').evaluate((el) => el === document.activeElement))
    check('language picker: the page behind is hidden from screen readers', await pageHidden())
    await p.keyboard.type('golang')
    check('language picker: letters go to the search, not the editor', (await typed(p)) === typedBefore)
    check(
      'language picker: an alias finds the language',
      (await langDialog.getByRole('menuitemradio').count()) === 1 && (await langDialog.getByRole('menuitemradio').innerText()).startsWith('Go'),
    )
    // Typing highlights the first match, so Enter alone chooses it.
    await p.keyboard.press('Enter')
    await langDialog.waitFor({ state: 'detached' })
    check('language picker: Enter chooses it', (await p.locator('#language-button').innerText()).includes('Go'))
    check('language picker: focus goes back to the editor', await eventually(async () => (await active()).typing))
    check('language picker: the page is visible again', !(await pageHidden()))
    await p.locator('#language-button').click()
    await langDialog.waitFor()
    await p.keyboard.press('Escape')
    await langDialog.waitFor({ state: 'detached' })
    check('language picker: Esc closes it without a change', (await p.locator('#language-button').innerText()).includes('Go'))
    // A fast typist: the name and Enter in one go, before React Aria has settled its highlight.
    await p.keyboard.press('Control+Shift+L')
    await langDialog.waitFor()
    await p.keyboard.type('python')
    await p.keyboard.press('Enter')
    await langDialog.waitFor({ state: 'detached' })
    check('language picker: typing a name and Enter at once chooses it', (await p.locator('#language-button').innerText()).includes('Python'))

    // Theme picker: live preview, put back on Esc; "More settings" goes to Settings.
    const theme = () => p.evaluate(() => document.documentElement.dataset.syntypeTheme ?? 'system')
    const themeBefore = await theme()
    await p.locator('.theme-button').focus()
    await p.keyboard.press('Enter')
    const themeDialog = p.getByRole('dialog', { name: 'Choose a theme' })
    await themeDialog.waitFor()
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('ArrowDown')
    await p.waitForTimeout(600)
    const previewed = await theme()
    check('theme picker: the highlighted theme previews', previewed !== themeBefore, `${themeBefore} → ${previewed}`)
    check('theme picker: the highlighted row has its bar', await themeDialog.locator('[data-focused]').evaluate((row) => getComputedStyle(row, '::before').opacity === '1'))
    check('theme picker: themes only, no switches', (await themeDialog.getByRole('switch').count()) === 0)
    await p.keyboard.press('Escape')
    await themeDialog.waitFor({ state: 'detached' })
    check('theme picker: Esc puts the theme back', (await theme()) === themeBefore, await theme())
    await p.locator('.theme-button').focus()
    await p.keyboard.press('Enter')
    await themeDialog.waitFor()
    await themeDialog.getByRole('button', { name: /More settings/ }).click()
    await p.getByRole('heading', { name: 'Settings' }).waitFor()
    check('theme picker: “More settings” opens Settings at /settings', new URL(p.url()).pathname === '/settings', p.url())
    // Settings by keyboard: a font with the arrows, the caret switch with Space; Ctrl+, from anywhere.
    const fontGroup = p.getByRole('radiogroup', { name: 'Code font' })
    await fontGroup.getByRole('radio', { checked: true }).focus()
    await p.keyboard.press('ArrowDown')
    check('settings: an arrow key chooses the next code font', await fontGroup.getByRole('radio', { name: 'Fira Code' }).isChecked())
    await p.keyboard.press('ArrowUp')
    const caretSwitch = p.getByRole('switch', { name: 'Smooth caret' })
    const caretBefore = await caretSwitch.isChecked()
    await caretSwitch.focus()
    await p.keyboard.press(' ')
    check('settings: Space switches “Smooth caret”', (await caretSwitch.isChecked()) !== caretBefore)
    await p.keyboard.press(' ')
    await p.getByRole('button', { name: 'Type', exact: true }).click()
    await p.keyboard.press('Control+,')
    await p.getByRole('heading', { name: 'Settings' }).waitFor()
    check('settings: Ctrl+, opens Settings', new URL(p.url()).pathname === '/settings', p.url())
    await p.getByRole('button', { name: 'Type', exact: true }).click()

    // About: the page's own section, in a dialog titled by its heading; Tab stays inside; put back on close.
    const aboutParent = await p.evaluate(() => document.getElementById('about')?.parentElement?.tagName)
    await p.getByRole('button', { name: 'About Syntype' }).click()
    const about = p.getByRole('dialog')
    await about.waitFor()
    check(
      'about: titled by the section’s heading',
      ((await about.getAttribute('aria-labelledby')) ?? '') !== '' && (await p.evaluate(() => !!document.querySelector('[role="dialog"] #about'))),
    )
    let inside = true
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press('Tab')
      inside &&= (await active()).inDialog
    }
    check('about: Tab stays inside', inside)
    check('about: the page behind is hidden', await pageHidden())
    await p.keyboard.press('Escape')
    await about.waitFor({ state: 'detached' })
    check('about: Esc closes it and the section goes back in place', (await p.evaluate(() => document.getElementById('about')?.parentElement?.tagName)) === aboutParent)

    // Signed in: the account menu and its dialogs.
    const signed = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await signed.addCookies([{ name: SESSION_COOKIE, value: await testSession(), url: BASE }])
    const q = await signed.newPage()
    await q.goto(`${BASE}/python`)
    const accountButton = q.getByRole('button', { name: /,\s*account$/ })
    await accountButton.click()
    await q.getByRole('menu').waitFor()
    check('account: the button opens a menu', (await q.getByRole('menuitem').count()) === 4)
    await q.keyboard.press('Escape')
    await q.getByRole('menu').waitFor({ state: 'detached' })
    // From the keyboard, focus starts on the first item (opened by pointer, it's on the menu itself).
    await accountButton.focus()
    await q.keyboard.press('Enter')
    await q.getByRole('menu').waitFor()
    check('account: opened by keyboard, focus starts on the first item', await q.getByRole('menuitem', { name: 'Change name' }).evaluate((el) => el === document.activeElement))
    await q.keyboard.press('Escape')
    await q.getByRole('menu').waitFor({ state: 'detached' })
    check('account: Esc closes the menu and focus returns to the button', await eventually(() => accountButton.evaluate((el) => el === document.activeElement)))
    await q.keyboard.press('Enter')
    await q.getByRole('menu').waitFor()
    await q.keyboard.press('Enter')
    const nameDialog = q.getByRole('dialog', { name: 'Change your name' })
    await nameDialog.waitFor()
    check('account: Enter on Change name opens the name dialog, focus in its field', await q.getByRole('textbox', { name: 'Name' }).evaluate((el) => el === document.activeElement))
    await q.keyboard.press('Escape')
    await nameDialog.waitFor({ state: 'detached' })
    await accountButton.click()
    await q.getByRole('menuitem', { name: 'Account & data' }).click()
    const settings = q.getByRole('dialog', { name: 'Account & data' })
    await settings.waitFor()
    await settings.getByRole('button', { name: 'Close', exact: true }).last().click()
    await settings.waitFor({ state: 'detached' })
    check('account: Account & data opens and its Close button closes it', true)
    await accountButton.click()
    await q.getByRole('menuitem', { name: 'My runs' }).click()
    await q.getByRole('heading', { name: 'My runs' }).waitFor()
    check('account: My runs goes to My runs', true)

    // Report: from a board row's flag; Esc closes and focus returns to the flag.
    await q.goto(`${BASE}/leaderboard?lang=python&length=short&snippet=clamp.py`)
    const flag = q.getByRole('button', { name: /^Report LinusFast/ })
    await flag.click()
    const report = q.getByRole('dialog', { name: /Report LinusFast/ })
    await report.waitFor()
    check('report: the flag opens the report dialog, Send disabled until a reason is chosen', await report.getByRole('button', { name: 'Send report' }).isDisabled())
    await q.keyboard.press('Escape')
    await report.waitFor({ state: 'detached' })
    check('report: Esc closes it and focus returns to the flag', await eventually(() => flag.evaluate((el) => el === document.activeElement)))

    // The ghost (docs/rounds/2026-12-02-ghost.md): the status-bar menu by keyboard, and racing a board run.
    await q.goto(`${BASE}/python`)
    const ghostButton = q.getByRole('button', { name: /^Ghost: off/ })
    await ghostButton.focus()
    await q.keyboard.press('Enter')
    await q.getByRole('menu').waitFor()
    check('ghost: the status-bar button opens a menu of Off, Your best and The leader', (await q.getByRole('menuitemradio').count()) === 3)
    await q.keyboard.press('Escape')
    await q.getByRole('menu').waitFor({ state: 'detached' })
    check('ghost: Esc closes it and focus returns to the button', await eventually(() => ghostButton.evaluate((el) => el === document.activeElement)))
    await ghostButton.focus()
    await q.keyboard.press('Enter')
    await q.getByRole('menu').waitFor()
    await q.getByRole('menuitemradio', { name: 'The leader' }).click()
    await q.getByRole('menu').waitFor({ state: 'detached' })
    check(
      'ghost: choosing The leader shows who you’d race (or why not)',
      await eventually(async () => /^Ghost: (?!off|loading)/.test(await q.getByRole('button', { name: /^Ghost:/ }).innerText())),
    )
    await q.locator('#type-input').focus()
    await q.keyboard.press('Control+k')
    await q.keyboard.press('g')
    check('ghost: Ctrl+K, then G cycles it (The leader → Off)', await eventually(async () => (await q.getByRole('button', { name: /^Ghost: off/ }).count()) === 1))
    await q.goto(`${BASE}/leaderboard?lang=python&length=short&snippet=clamp.py`)
    // The rows whose keys were kept offer "race"; the first one's player is the ghost.
    const race = q.getByRole('button', { name: /^Race .+’s run$/ }).first()
    const racer = ((await race.getAttribute('aria-label')) ?? '').replace(/^Race (.+)’s run$/, '$1')
    await race.click()
    check('race: a board row’s “race” opens its snippet', await eventually(async () => (await q.locator('.tab').innerText()).includes('clamp.py')))
    check('race: … with that run as the ghost', await eventually(async () => (await q.locator('.statusbar').innerText()).includes(`Ghost: ${racer} · `)), racer)
    await typeNext(q, 3)
    check('race: the ghost’s caret races beside you', await eventually(async () => (await q.locator('.ghost-caret').count()) === 1))
    // The run's typing aids are for the race only (Atif, 2 December 2026): not saved, and yours come back.
    const savedAutocomplete = await q.evaluate(() => localStorage.getItem('syntype:autocomplete'))
    check('race: the run’s typing aids aren’t saved as yours', savedAutocomplete !== 'false', String(savedAutocomplete))
    const raceAutocomplete = await pressed(q, 'autocomplete')
    await q.keyboard.press('Control+Enter')
    check(
      'race: the next snippet brings your own aids back',
      await eventually(async () => (await pressed(q, 'autocomplete')) === String(savedAutocomplete !== 'false')),
      `${raceAutocomplete}`,
    )
    check('race: … and ends the race', await eventually(async () => /Ghost: off/.test(await q.locator('.statusbar').innerText())))
    await q.goto(`${BASE}/leaderboard?lang=python&length=short&snippet=clamp.py&replay=run-p01-clamppy`)
    await q.getByRole('button', { name: 'Race this run' }).click()
    check(
      'race: a replay’s “Race this run” does the same',
      await eventually(async () => /Ghost: .+ · \d+ WPM/.test(await q.locator('.statusbar').innerText())),
      await q
        .locator('.statusbar')
        .innerText()
        .catch(() => q.url()),
    )

    // A sign-in problem shows as an error toast that stays until dismissed.
    await q.goto(`${BASE}/python?signin=expired`)
    const alert = q.locator('[data-slot="toast"][data-tone="error"]')
    await alert.waitFor()
    check('toast: a sign-in problem shows as an error toast', (await q.getByRole('alert').innerText()).length > 0)
    await alert.getByRole('button', { name: 'Dismiss' }).click()
    await alert.waitFor({ state: 'detached' })
    check('toast: Dismiss hides it', true)

    // ——— My runs and the leaderboards (design system step 12) ———
    const r = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
    await r.goto(`${BASE}/settings`)
    await r.locator('input[type="file"]').setInputFiles(HISTORY_PATH)
    await r.getByText(/^Imported/).waitFor()
    check('settings: importing a history file confirms in a toast', true)
    await r.goto(`${BASE}/runs?lang=python&length=short`)
    const openClamp = r.getByRole('button', { name: 'Open clamp.py' })
    await openClamp.waitFor()
    check('runs: the table is a real table', (await r.getByRole('table').count()) === 1 && (await r.getByRole('columnheader', { name: 'Best' }).count()) === 1)
    await openClamp.focus()
    await r.keyboard.press('Enter')
    await r.getByRole('heading', { name: 'clamp.py' }).waitFor()
    check('runs: a row’s own link opens it from the keyboard', true)
    await r.getByRole('link', { name: 'My runs' }).click()
    await openClamp.waitFor()
    check('runs: the breadcrumb goes back', true)
    await r.getByRole('cell', { name: 'squares.py', exact: true }).click()
    await r.getByRole('heading', { name: 'squares.py' }).waitFor()
    check('runs: a click anywhere on a row opens it', true)
    await r.goBack()
    await openClamp.waitFor()
    // Length, by keyboard: one Tab stop, arrows inside.
    await r.getByRole('radio', { name: 'short', exact: true }).focus()
    await r.keyboard.press('ArrowRight')
    await r.keyboard.press('Space')
    check('runs: → Space in Length chooses medium', (await r.getByRole('radio', { name: 'medium', exact: true }).getAttribute('aria-checked')) === 'true')
    check('runs: … and the table shows medium snippets', (await r.getByRole('button', { name: 'Open clamp.py' }).count()) === 0)
    await r.getByRole('radio', { name: 'short', exact: true }).click()
    await r.getByRole('radio', { name: 'custom', exact: true }).click()
    check(
      'runs: “custom” shows the aid toggles',
      (await r.getByRole('toolbar', { name: 'Exactly these aids' }).count()) === 1 || (await r.getByRole('button', { name: 'auto-indent', exact: true }).count()) === 1,
    )
    await r.getByRole('radio', { name: 'any', exact: true }).click()
    // The language picker shows your run counts here.
    await r.getByRole('button', { name: 'Python', exact: true }).click()
    const runsPicker = r.getByRole('dialog', { name: 'Choose a language' })
    await runsPicker.waitFor()
    const pythonRow = (
      await runsPicker
        .getByRole('menuitemradio', { name: /Python/ })
        .first()
        .innerText()
    ).replace(/\s+/g, ' ')
    check('runs: the language picker shows your run count', /\d+ runs?/.test(pythonRow) && !/snippets/.test(pythonRow), pythonRow)
    await r.keyboard.press('Escape')
    await runsPicker.waitFor({ state: 'detached' })
    // Clearing asks first; Esc keeps the runs.
    await r.getByRole('button', { name: /^Clear .* runs…$/ }).click()
    const confirm = r.getByRole('alertdialog')
    await confirm.waitFor()
    check('runs: Clear asks in a dialog, focus on Cancel', await confirm.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement))
    await r.keyboard.press('Escape')
    await confirm.waitFor({ state: 'detached' })
    check('runs: … Esc keeps the runs', (await openClamp.count()) === 1)
    // The replay: slider and speed by keyboard; Esc closes it.
    await r.goto(`${BASE}/runs?lang=python&length=short&snippet=clamp.py`)
    await r
      .getByRole('button', { name: /^Replay the run/ })
      .first()
      .click()
    const scrub = r.getByRole('slider', { name: 'Position in the replay' })
    await scrub.waitFor()
    await r.getByRole('button', { name: 'Pause' }).click()
    await scrub.focus()
    await r.keyboard.press('Home')
    const atStart = await scrub.inputValue()
    await r.keyboard.press('PageUp')
    check('replay: Page Up moves the position', (await scrub.inputValue()) !== atStart, `${atStart} → ${await scrub.inputValue()}`)
    check('replay: the code area is a Tab stop', await r.getByRole('region', { name: 'Code' }).evaluate((el) => el.tabIndex === 0))
    await r.getByRole('radio', { name: '2×' }).click()
    check('replay: speed is a choice', (await r.getByRole('radio', { name: '2×' }).getAttribute('aria-checked')) === 'true')
    await r.keyboard.press('Escape')
    await r.getByRole('heading', { name: 'clamp.py' }).waitFor()
    check('replay: Esc closes it', true)

    // The leaderboards: a board from its row's link, back by the breadcrumb; loading shows placeholders.
    await r.goto(`${BASE}/leaderboard?lang=python&length=short`)
    await r.getByRole('button', { name: 'clamp.py board' }).click()
    await r.getByRole('columnheader', { name: 'Player' }).waitFor()
    check('boards: a row’s link opens its board', (await r.getByRole('row').count()) > 3)
    await r.getByRole('link', { name: 'Python' }).click()
    await r.getByRole('button', { name: 'clamp.py board' }).waitFor()
    check('boards: the breadcrumb goes back to the language', true)

    // ——— Admin (design system step 13): tabs, and confirmations that ask first ———
    await r.goto(`${BASE}/admin#reports`)
    const reportsTab = r.getByRole('tab', { name: 'Reports' })
    await reportsTab.waitFor()
    await r.getByRole('button', { name: 'Resolve' }).first().waitFor()
    await reportsTab.focus()
    await r.keyboard.press('ArrowRight')
    check('admin: → moves to the Players tab', (await r.getByRole('tab', { name: 'Players' }).getAttribute('aria-selected')) === 'true')
    check('admin: … and the address follows', await eventually(async () => new URL(r.url()).hash === '#players'))
    check('admin: focus stays on the tabs (the search box doesn’t take it)', await r.getByRole('tab', { name: 'Players' }).evaluate((el) => el === document.activeElement))
    await r.keyboard.press('ArrowLeft')
    await r.getByRole('button', { name: 'Resolve' }).first().waitFor()
    const reportCount = await r.getByRole('button', { name: 'Resolve' }).count()
    await r.getByRole('button', { name: 'Sign out everywhere' }).first().click()
    const ask = r.getByRole('alertdialog')
    await ask.waitFor()
    check('admin: Sign out everywhere asks first, focus on Cancel', await ask.getByRole('button', { name: 'Cancel' }).evaluate((el) => el === document.activeElement))
    await r.keyboard.press('Escape')
    await ask.waitFor({ state: 'detached' })
    const removeButton = r.getByRole('button', { name: 'Remove run' }).first()
    if (await removeButton.count()) {
      await removeButton.click()
      await ask.waitFor()
      check('admin: Remove run asks first', (await ask.getByRole('heading').innerText()).includes('Take this run off'))
      await ask.getByRole('button', { name: 'Cancel' }).click()
      await ask.waitFor({ state: 'detached' })
    }
    check('admin: cancelling changes nothing', (await r.getByRole('button', { name: 'Resolve' }).count()) === reportCount && (await r.locator('[data-slot="toast"]').count()) === 0)
  } finally {
    await browser.close()
  }
  for (const [name, ok, detail] of results) console.log(`${ok ? '✓' : '✗'} ${name}${detail && !ok ? ` (${detail})` : ''}`)
  const failed = results.filter(([, ok]) => !ok).length
  console.log(`${results.length - failed} of ${results.length} passed`)
  return failed === 0
}

if (isEntry(import.meta.url)) await runAlone(checkControls)
