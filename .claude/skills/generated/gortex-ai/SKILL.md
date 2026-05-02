---
name: gortex-ai
description: "Work in the ai area — 3 symbols across 1 files (86% cohesion)"
---

# ai

3 symbols | 1 files | 86% cohesion

## When to Use

Use this skill when working on files in:
- `src/lib/ai/gemma-transport.ts`

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/ai/gemma-transport.ts` | start, GemmaTransport, reconnectToStream |

## How to Explore

```
get_communities with id: "community-14"
smart_context with task: "understand ai", format: "gcx"
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
