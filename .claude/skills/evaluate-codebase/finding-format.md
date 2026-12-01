# Finding format

Every finding from a codebase evaluation has these fields, in this order. `fix-round` splits agents by **Files touched**, so it must be complete.

```
### <n>. <title: what's wrong, in a few words>

- **Impact:** critical | high | medium | low
- **Effort:** S | M | L
- **Evidence:** `path/to/file.ts:123` (one or more), with a line on what it shows
- **Proposed fix:** what to change, in one to three sentences
- **Files touched:** every file the fix will edit or create, tests included
```

## Impact

| Level | Means | Examples |
| --- | --- | --- |
| **critical** | Data loss, a security hole, or a bug players see | a run lost on submit; an admin route without `auth: 'admin'`; a CSP gap; a wrong WPM |
| **high** | Will cause bugs, or blocks growth | a rule with no test guarding it; a module every new language must edit by hand; a migration that old code can't run on |
| **medium** | Friction: slows work or invites mistakes | duplicated logic in two places; a confusing name; a slow test |
| **low** | Tidiness | dead code; a stale comment; inconsistent naming |

Pick the highest level the evidence supports, not the one the fix deserves. A suspicion without evidence isn't a finding: check it first.

## Effort

- **S:** under an hour; one or two files.
- **M:** a few hours; a handful of files, maybe a new test.
- **L:** a day or more, or a change across many files, a migration, or an `ENGINE_VERSION` bump.

## Evidence

A real `file:line` the reader can open, plus what it shows. Command output (a failing check, a size report) counts when quoted with the command that produced it.
