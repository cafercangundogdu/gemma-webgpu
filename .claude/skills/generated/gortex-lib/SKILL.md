---
name: gortex-lib
description: "Work in the lib area — 3 symbols across 1 files (67% cohesion)"
---

# lib

3 symbols | 1 files | 67% cohesion

## When to Use

Use this skill when working on files in:
- `src/lib/db.ts`

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/db.ts` | createConversation, withStore, saveMessages |

## Entry Points

- `src/lib/db.ts::createConversation`
- `src/lib/db.ts::saveMessages`
- `src/lib/db.ts::withStore`

## Connected Communities

- **models** (1 cross-edges)
- **lib** (1 cross-edges)

## How to Explore

```
get_communities with id: "community-9"
smart_context with task: "understand lib", format: "gcx"
find_usages with id: "src/lib/db.ts::createConversation", format: "gcx"
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
