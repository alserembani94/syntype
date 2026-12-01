import { themeAttrs } from '../themes'

/** A few of the theme's own colours, drawn from its CSS by scoping the theme to the swatch. */
export function Swatch({ themeId }: { themeId: string }) {
  return (
    <span className="inline-flex gap-0.75 rounded-md border bg-card px-1.5 py-1" {...themeAttrs(themeId)} aria-hidden="true">
      <i className="size-2.25 rounded-full bg-foreground" />
      <i className="size-2.25 rounded-full bg-primary" />
      <i className="size-2.25 rounded-full bg-code-keyword" />
      <i className="size-2.25 rounded-full bg-code-string" />
    </span>
  )
}
