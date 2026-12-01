// The axe exemptions. No imports, so Node scripts (check:a11y) can use them without loading axe-core.

/** A rule switched off for some elements, with the reason it doesn't apply there. */
export interface Exemption {
  rule: string
  selector: string
  why: string
}

/**
 * Every axe exemption, each with its reason: the one list the browser tests
 * (src/gallery/gallery.browser.test.tsx, src/components/composites/axe.browser.test.tsx,
 * through ./axe) and npm run check:a11y (scripts/visual/a11y.ts) use.
 * Add one only with a reason as strong as these (CLAUDE.md, A9).
 */
export const AXE_EXEMPTIONS = {
  /**
   * A picker's or Command's list scrolls but isn't itself focusable: focus stays in the
   * search box and the arrow keys move a virtual highlight through the list, scrolling it
   * (the WAI-ARIA combobox pattern, aria-activedescendant), so keyboard users reach every row.
   */
  commandList: { rule: 'scrollable-region-focusable', selector: '[data-slot="command-list"]', why: 'virtual focus from the search box' },
  /**
   * The one theme outside WCAG AA (rule T6): One Dark Pro keeps its own comment and error
   * colours (3.73, 4.38 and 3.97:1 where they fail), as docs/contrast-testing.md records.
   * The browser tests record these failures instead (a snapshot, KNOWN) so they can only shrink.
   */
  oneDarkPro: { rule: 'color-contrast', selector: '[data-syntype-theme="one-dark-pro"]', why: 'One Dark Pro stays faithful to its source colours' },
} as const satisfies Record<string, Exemption>
