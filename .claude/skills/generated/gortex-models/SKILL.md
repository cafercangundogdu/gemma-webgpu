---
name: gortex-models
description: "Work in the models area — 3 symbols across 1 files (51% cohesion)"
---

# models

3 symbols | 1 files | 51% cohesion

## When to Use

Use this skill when working on files in:
- `src/lib/models/manager.ts`

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/models/manager.ts` | generate, parseToolCalls, stripSpecialTokens |

## Entry Points

- `src/lib/models/manager.ts::ModelManager.generate`
- `src/lib/models/manager.ts::stripSpecialTokens`
- `src/lib/models/manager.ts::parseToolCalls`

## Connected Communities

- **models** (1 cross-edges)

## How to Explore

```
get_communities with id: "community-13"
smart_context with task: "understand models", format: "gcx"
find_usages with id: "src/lib/models/manager.ts::ModelManager.generate", format: "gcx"
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
