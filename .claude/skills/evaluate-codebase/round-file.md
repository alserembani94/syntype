# Round file template

`docs/rounds/<YYYY-MM-DD>.md`: the round's to-do list while it runs. `fix-round` marks scope and status here and deletes the file when the round ends.

```markdown
# Round <YYYY-MM-DD>

Evaluation of <areas>, <n> findings. Scope: chosen by Atif on <date> (until then, "not chosen").

| # | Title | Impact | Effort | Area | Overlaps | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Run lost when submit fails offline | critical | M | Server | ⚠ 4 (`worker/lib/api.ts`) | in scope |
| 2 | … | | | | | not chosen |

## Findings

### 1. Run lost when submit fails offline

- **Impact:** critical
- **Effort:** M
- **Evidence:** …
- **Proposed fix:** …
- **Files touched:** …
```

Status is one of: not chosen, in scope, in progress (agent), in review, merged, declined (reason), to backlog.
