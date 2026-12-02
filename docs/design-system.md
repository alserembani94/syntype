# Syntype's design system

How Syntype's UI is built, one entry per component and composite: when to use it, when not, its default, a good and a bad example from our code, and its states. The rules themselves (D1–D7, A1–A9, T1–T5) live in CLAUDE.md, and the gallery (`/admin/gallery`) shows every entry here in every state and theme. Only what's built is here; anything undecided says **ask Atif**.

## Layers

| Layer | Where | What goes in it |
| --- | --- | --- |
| Primitives | `src/design/primitives.css` | Raw values: one palette per theme family (from the theme's source files), and the scales for type, radius, shadow, motion and spacing. A new size starts here (D1). |
| Roles | `src/themes/themes.css` | One block per theme giving every role (`--primary`, `--muted-foreground`, `--code-keyword` …) a primitive from that theme's own palette (T5). Each theme's entry in `THEMES` (`src/themes/index.ts`) names its palette (`family`) and whether it's light or dark (`scheme`); the tests read them from there, and so does the code that sets `data-scheme`, which the `dark:` variant follows. |
| Utilities | `src/styles/tailwind-theme.css` | Tailwind exposes each role as utilities (`bg-primary`, `text-muted-foreground`), the theme's glow as `text-shadow-glow` (big numbers, the brand; none in most themes), and `dark:` as the dark themes: an element is dark inside `data-scheme="dark"`, which `applyTheme` (and `startTheme`, once per page load in each entry), the boot scripts of every page (`index.html`, `admin.html`, `admin/gallery.html`, from the scheme `saveTheme` keeps), swatches and the gallery's panels set beside `data-syntype-theme` (`themeAttrs`); System sets none and follows the computer. Also Syncat's animations (`animate-cat-…`), whose keyframes ship only with the classes that use them. No other colours exist (D2). Arbitrary values are for layout geometry only; anything repeated becomes a theme value instead (D1). |
| Components | `src/components/ui/` | shadcn's, Nova style on React Aria, installed with `npm run ui:add` and kept as installed apart from marked `Local edit:` comments. Two edits repeat in many components, so `ui:add` makes them itself (`REWRITES` in `scripts/design/palette.ts`) and `ui.test.ts` fails if either comes back: focus rings at full strength (`ring-ring`, not `ring-ring/50`) and field edges on `--input-border`. Which components have field edges is a list (`FIELDS`, and `NOT_FIELDS` for the outline button, tabs and toggle that keep `--input`); a new component with `border-input` must join one, or `ui:add` warns and `ui.test.ts` fails. |
| Composites | `src/components/composites/` | Ours, built from components: the picker, the toast, chip rows and others below. |
| Blocks | `src/blocks/`, `src/components/ViewParts.tsx` | Pieces of real screens: the header, the settings row, a view's title row, a stat card. |
| The editor | `src/styles/editor.css` | The one hand-written stylesheet: the code, caret, suggestion box and charts, kept as plain CSS on the roles because every keystroke goes through it. |

**Merging classes.** Components join their own classes with a caller's `className` through `cn()` (`src/lib/utils.ts`, the `cn` package), which drops the earlier of two conflicting classes, so `className="py-3"` replaces a default `py-2`. It doesn't know three of our own theme values: it reads `text-display` and `text-display-sm` as colours (so beside `text-primary` one of them is dropped, and beside `text-sm` both stay) and keeps `text-shadow-glow` beside `text-shadow-none`. So don't override those three through `className`: put them in the component's own classes, or give it a variant. `src/lib/cn.test.ts` pins these misreads and fails once `cn` learns them, which is when this note can go. (Fitting `cn` to our CSS, or swapping in `tailwind-merge`, would fix it for about 1–2 KB less code but a build step or a hand-kept list; not worth it while nothing hits it.)

Not decided yet, so **ask Atif** first: a warning colour (there's no `--warning` role), forced-colours (Windows High Contrast) styling, and a sheet for pickers on phones (they're top-anchored dialogs today).

## Components

Each entry: **Use** · **Not for** · **Default** · good (✓) and bad (✗) from our code · **States** the gallery shows.

### Actions

**Button** (`ui/button.tsx`). Use: anything that does something on press. Not for: going to a URL (`LinkButton`), on/off state (`Toggle`). Default: `variant="default"` (filled primary) for a view's main action, `outline` for the rest, `ghost` for icon buttons in a row, `destructive` for removing or hiding, `link` inside a sentence or a table row. Size `sm` in dense places (admin, storage row), `icon-sm`/`icon-lg` for icons with an `aria-label` and a `Tip`.
✓ `Type this snippet` in `RunsView.tsx` (`<Button onPress={onType}>`). ✓ Results' Next: `variant="ghost" size="icon-lg"` with `Tip` and `aria-label`.
✗ A `<button className="btn">` with its own CSS (the old legacy buttons). ✗ An icon button without `aria-label`.
States: default, hover, focus-visible, pressed, disabled (`isDisabled`), each variant.

**LinkButton** (`ui/button.tsx`). Use: a link that looks like a button (Admin's Back to Syntype, Watch replay). Not for: in-app navigation that isn't a URL change (use `Button` with `onPress`).

**Toggle** (`ui/toggle.tsx`). Use: one on/off action with state, like the results' Review. Not for: a setting with a label (`LabelledSwitch`), a group of chips (`Toggles`). Default: style the selected state with the app's highlight (`aria-pressed:bg-accent aria-pressed:text-primary`), as `Results.tsx` does.

**ToggleGroup** (`ui/toggle-group.tsx`). Use it through `Choice` and `Toggles` below, which add our selected style and the shared key handling.

### Forms

**Input** with **Field**, **FieldLabel**, **FieldDescription** (`ui/input.tsx`, `ui/field.tsx`). Use: any text entry, always inside a `Field` with a visible label; hints and errors in `FieldDescription`, linked with `aria-describedby`. Not for: search over a list (`Picker`). Its edge is `--input-border`, which every theme holds to 3:1 against the page (WCAG 1.4.11); `--input` is only its fill. Checkboxes, radios and a switch's off track use the same edge.
✓ The name step in `AccountDialogs.tsx`: `Field` → `FieldLabel htmlFor` → `Input aria-invalid aria-describedby` → `FieldDescription`.
✗ A placeholder as the only label. ✗ `autoFocus` on a field that appears when a tab opens: it pulls focus off the tabs (fixed in Admin's player search).
States: default, focus, invalid, disabled.

**Textarea** (`ui/textarea.tsx`). The report note. Same rules as Input.

**Checkbox** and **Switch** (`ui/checkbox.tsx`, `ui/switch.tsx`). Use them through `LabelledCheckbox` and `LabelledSwitch`, so the visible text names and toggles the control. Checkbox for a choice in a form (Show me on the leaderboards); Switch for a setting that applies at once (Smooth caret).

**RadioGroup** (`ui/radio-group.tsx`). Use: one of a few options with explanations (the report's reasons). Not for: a short chip row (`Choice`).

**Slider** (`ui/slider.tsx`). Use: a position or amount (the replay's position). Keyboard: ← → step, Page Up/Down a tenth, Home/End.

### Overlays

**Dialog** (`ui/dialog.tsx`). Use: a task that needs the person's attention (sign in, your name, Account & data). Default: a `DialogTitle`, close button, `DialogFooter` for the actions; account dialogs go through `AccountDialog` (`AccountDialogs.tsx`), which pins them to the top on phones. `ShareDialog` (result screen, `S`) shows an image preview with its alt text above the footer's actions; its first action takes focus once the image is ready. If drawing fails, a destructive `Alert` takes the preview's place and the only action is Back to results. The backdrop dims 45% (a local edit). Not for: a yes/no about something destructive (`AlertDialog`), a list of actions (`DropdownMenu`), a message (toast).
✗ A hand-made modal div with its own focus trap (four existed before step 11).
States: open, with its focus inside; closing returns focus.

**AlertDialog** (`ui/alert-dialog.tsx`). Use: confirming something destructive or hard to undo (Clear runs, Remove run, Sign out everywhere). Default: focus on Cancel (`autoFocus`), the action `variant="destructive"`. Admin's `Confirmed` helper wraps a button and its dialog.
✗ `window.confirm()`: unthemed, and different in every browser.

**DropdownMenu** (`ui/dropdown-menu.tsx`). Use: a list of actions under a button (the account menu). Opened from the keyboard, focus starts on the first item.

**Tooltip** (`ui/tooltip.tsx`). Use it through `Tip`.

**Popover**, **Sheet**, **Collapsible**: installed and in the gallery, not used by the app yet. Ask Atif before introducing one on a screen.

### Display

**Card** (`ui/card.tsx`). Use: a group of content on the page (summary stats, a reported player, a table's frame with `className="py-0"`). Not for: a dialog's body.

**Badge** (`ui/badge.tsx`). Use: a short label on a value (“best”, “you”, a report reason, a typing aid). Default: `outline`; `destructive` for problems; through `Mark` in tables.

**Breadcrumb** (`ui/breadcrumb.tsx`). Use it through `Crumbs`.

**Empty** (`ui/empty.tsx`). Use it through `Note`: nothing to show, or a failure.

**Kbd** (`ui/kbd.tsx`). Use: a key in text (the hints under the editor, the results' hint line). Through `Shortcut` inside tooltips.

**Skeleton** (`ui/skeleton.tsx`). Use it through `TableSkeleton` while a table loads. Local edit: `bg-foreground/10`, visible on dark cards.

**Spinner**, **Separator**, **Alert**, **Tabs**: Tabs for sections of one page (admin); Alert for a problem inside a form (the report dialog). Spinner and Separator are in the gallery, not used on screens yet.

**Table** (`ui/table.tsx`) is React Aria's interactive grid on this base: don't use it for data. Use `DataTable`.

## Composites

**Choice** and **Toggles** (`composites/choices.tsx`). Use: a row of chips: one of several (`Choice`: length, filters, speed), or any number on/off (`Toggles`: typing aids). One Tab stop, ← → inside; options take an optional `tip`. Default: `Choice` filled, `outline` for filters beside it.
✓ `ConfigBar.tsx`, `RunsView.tsx`'s typing-aid filter.
✗ A row of separate buttons with `aria-pressed` (each a Tab stop).

**Tip** and **Shortcut** (`composites/tip.tsx`). Use: explaining a control, with its shortcut as keys (`shortcut="Ctrl+Shift+L"`, `"⌘⇧L"`, `"Ctrl+K, then T"`, `"Enter"`). Replaces `title` everywhere (A4). The trigger must be focusable: wrap a `Button`, or text through `Explained` (`RunsView.tsx`) or `Explain` (`Results.tsx`).

**Picker** (`composites/picker.tsx`). Use: choosing from a long, sectioned list with search (languages, themes). Options: `matches` for our own search rules, `onActive` for live preview, `footer` for extra controls. One Esc closes it; Enter chooses even when typed straight after the name. Load it on demand (`lazy()`), as `App.tsx` does. ✓ `ThemePicker.tsx` badges themes flagged `wcag: 'AA'` with "WCAG AA" (an outline `Badge`, hidden from screen readers, with "meets WCAG AA contrast" in visually hidden text) and lists them for "wcag", "accessible" or "aa".

**Toaster** and **useToast** (`composites/toast.tsx`, `use-toast.ts`). Use: a message after something happened (report sent, export done). `toast.show(text)` hides after 6 s; `{ tone: 'error' }` stays until dismissed and is announced as an alert. One `Toaster` per page root.
✗ A message written into the page next to the button.

**ReportDialog** (`composites/report-dialog.tsx`). The report flow; its trigger is the flag button.

**AccountMenu** (`composites/account-menu.tsx`). The account button and its menu. The button's content is its accessible name: end it with a screen-reader-only “, account”.

**LabelledSwitch** and **LabelledCheckbox** (`composites/labelled.tsx`). See Checkbox and Switch.

**BrandMark** (`composites/brand-mark.tsx`). Use: the logo, always beside the name "Syntype" (header, admin, gallery); it's decorative (`aria-hidden`), so the name carries the meaning. Size with `size-*`. Draws in `primary` with the prompt in `primary-foreground`, so it follows the theme. Rules for the logo itself: `docs/brand.md`.
✗ The mark alone as a link or button without a label.

**GhostMenu** (`composites/ghost-menu.tsx`). The status bar's ghost control before a run: a small ghost button saying what you'd race (or why not), and a `DropdownMenu` with one choice checked (Off · Your best · The leader, each with a line on what it is; the leader only where there's a leaderboard). Out of the first load: it's fetched when the typing screen first shows its button, and `GhostStatus` shows the same button, inert, until it arrives. See "Ghost" below.

**Crumbs** (`composites/crumbs.tsx`). Use: where a view sits (`My runs › Python › short › clamp.py`); the parts you can go back to take `onPress`.

**DataTable** (`composites/data-table.tsx`). Use: any table of data. A real `<table>`; `numeric` right-aligns figures in tabular numbers; `onOpen` on a row opens it on a click anywhere, while the row's own link or button is the keyboard's way in. Wrap it in `Card className="py-0"`.
✓ The leaderboards and My runs. ✗ A row that's itself a Tab stop.

## View parts (`ViewParts.tsx`)

Shared by My runs and the leaderboards: `ViewTitle` and `ViewHead` (title or crumbs, with the view's main action on the right), `LanguageButton` (opens the picker, as in the settings row), `Stat` (a summary number in a card), `Mark` (a badge beside a value), `Muted`, `Note` (empty or failed, as `Empty`) and `TableSkeleton`.

## Settings (`SettingsView.tsx`)

The settings view at `/settings`, loaded on demand: a live preview (the real `CodeView`, read-only, on the current snippet, a third typed), then sections built from existing parts: **radio cards** (`RadioGroupItem` in `FieldLabel` and `Field`, as in the report dialog) for the theme (with `Swatch` and the WCAG AA badge) and the code font (each name in its own font), `Choice` for the code size, `LabelledSwitch` for the caret and Syncat, and `DeviceData` for the run history (`DeviceDataLine`, its short form, stays in My runs). Each section is a `Group`: a heading and one line on what it does.
- Every change applies at once; nothing to save or cancel.
- The theme picker (`ThemePicker.tsx`) stays for quick switching and holds themes only, with "More settings" at the bottom.
✓ Settings that last (how things look, what's kept). ✗ Settings of one run (length, typing aids): they stay in the settings row above the editor.

## Syncat, the status-bar cat (`Cat.tsx`)

A small pixel cat in the status bar's free stretch (its "lane"), so it never covers code and is there on the results too. Its frames are text grids in `components/cat/sprite.ts` (16 × 12 cells at 2 px, original art), drawn as SVG paths in three roles: outline `--muted-foreground`, fill `--card`, eyes `--primary` (its pairs are in `src/themes/pairs.ts`). It's styled with utilities on `Cat.tsx` (colours `fill-…` roles; its animations `animate-cat-frames`, `-heart`, `-purr`, `-sparkle` in `tailwind-theme.css`); only its lane, which the app's loading placeholder also holds, stays in `editor.css` with the status bar. The pet button's corners are `rounded-sm` (6 px; 4 px isn't on the scale).
- Calm by design: it takes only the run's phase and whether it's paused, so it never renders per key; it sleeps, still, while you type, and never reacts to keys, mistakes or speed. If you leave mid-run (Paused) it wakes and waits, watching the code; if you leave before a run or on the results (window or tab, not editor focus) it dozes after 1.5 s, and stretches awake when you're back. When the results appear it celebrates once (`cheer`, set by App): two hops every run, pixel sparkles for a personal best, and a dash across the bar with speed lines when the run beats the player's usual speed (`src/lib/usual.ts`: the median of their last 10 earlier runs with the same language, length and aids, from local history; at least 3 needed).
- Motion: keyframes step its frames and the Web Animations API walks it, never CSS transitions; every bout stops within 5 s, and the Syncat switch in Settings turns it off (WCAG 2.2.2). Reduced motion: poses only.
- Before and after a run, and while paused, it's a button ("Pet Syncat"; hover, focus ring, press). Petting picks a calm reaction at random, never the same twice running (a heart, a purr, a slow blink, kneading); its mood picks instead when it's dozing (a sleepy peek), waiting while paused (a head bump) or on a personal best's results (a happy hop, once). A pet during a reaction restarts it, so motion never stacks. A pointer press doesn't move focus, so petting never takes keys from the editor; while typing it's decoration only.
The status bar's counters keep the width of their largest value for the snippet (monospaced `ch`), so nothing beside them shifts while you type; when the results' text takes room, the cat hops to its new spot.
✓ The typing screen. ✗ Replays, My runs and the leaderboards.

## Ghost, a past run to race (`GhostStatus.tsx`, `GhostLayer.tsx`)

Decided 2 December 2026 (spec in the feature's round file while it runs; the rules in `docs/leaderboard.md`, "The ghost"). Off by default; chosen in three places that are one setting (`ghost`): the status-bar control before a run (`GhostMenu`), Settings' Ghost section (`Choice`), and Ctrl/⌘+K, then G.
- **The pin** (2 December 2026, replacing a dashed box that read like a selection; Atif, with a designer's and a product manager's review): a 2 px bar in `--muted-foreground` at the letter the ghost is on, 2 px shorter than the letter at each end (`PIN_INSET`), with a ghost-cat head on top: a solid 9 × 6 silhouette with see-through eyes (`GHOST_HEAD` in `components/cat/sprite.ts`), 2 px a cell, the same colour, never the player's orange (`components/ghostPin.ts`, `.ghost-caret` and `.ghost-head` in `editor.css`). It shows whether Syncat is on or off: it's the ghost's own shape. It doesn't animate; moving is motion enough. The gallery shows it mid-line, neck and neck, and on line 1.
- **The pin is a hint, not information.** Everything it shows is also on the status bar as text ("your best · 62 WPM · 1.2 s behind", at text contrast), so WCAG's 3:1 for graphics (1.4.11) doesn't apply to it. It still has to be seen: a `hint` pair in `pairs.ts` holds it at 2:1 in **every** theme (`themes.test.ts`), outside T6. Keep the status-bar text, or the exemption no longer holds.
- **It hides no code:** the bar sits between letters, as a caret does, and the head sits in the gap between lines, reaching at most the tips of the line above's descenders (line 1: the editor's top padding). No pill or label behind it.
- **A different shape from your caret:** shorter, and **never a bare bar**: the head is always attached, so the two aren't told apart by colour alone. On your caret's letter (neck and neck) your caret draws over the bar and the head stays.
- **Motion:** moved each animation frame by script, never by a CSS transition (a transition would cost script time per key, docs/performance.md); it glides along a line only with the smooth caret on and reduced motion off, and otherwise steps letter to letter. Off by default, and one action turns it off (WCAG 2.2.2).
- **Out of view** (long snippets scroll): a marker at the editor's edge, "ghost ↓ line 24" (`.ghost-marker`).
- **Announcements:** the gap isn't announced while typing; the race's result is, politely, when the run ends ("You beat your best by 2.4 s"). It's written into a status region the typing screen keeps mounted across runs (`announceRef`): a live region announces a change, and one created already holding its words, or filled by an effect in the same commit, often isn't announced.
- **Race this run:** a board row's "race" link (beside "replay", on current boards only) and a replay's "Race this run" button type that snippet with the run as the ghost and its typing aids, for the race only (a toast says so when they differ from yours; the next snippet brings yours back). The status bar names the run instead of the menu until the next snippet.
✓ The typing screen. ✗ Replays, My runs and Settings' preview.

## Pages without the app

The privacy and fair-play pages and each page's About section are written by `scripts/build-pages.mjs` with utility classes in the HTML; `app.css` scans that script. It skips `src/admin` and `src/gallery`, whose classes only `admin.css` needs. About is hidden once the app runs (`in-[.app-ready]:not-[.open]:hidden`) and opens as a dialog (`AboutDialog` moves the same element into a modal and adds `.open`).
