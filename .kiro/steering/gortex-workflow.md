---
inclusion: always
---

# Gortex Code Intelligence

Gortex is running as an MCP server. It indexes this repository into an in-memory knowledge graph and exposes tools for code navigation, impact analysis, and refactoring.

## Use Gortex tools instead of file reads whenever possible

### Navigation and Reading

| Instead of...                         | Use...                                   |
|---------------------------------------|------------------------------------------|
| Reading a whole file for one function | `get_symbol_source` with `id: "path/to/file.go::SymbolName"` (80% fewer tokens) — use `get_file_summary` first if you don't know the symbol name |
| Reading to find a function            | `get_symbol` or `get_editing_context`    |
| Multiple `get_symbol` calls           | `batch_symbols` (one call for N symbols) |
| Searching for references              | `find_usages` (zero false positives)     |
| Searching to find a symbol by name    | `search_symbols` (BM25 + camelCase)      |
| Filtering `search_symbols` by hand    | `winnow_symbols` — structured constraint chain (kind, language, community, path_prefix, min_fan_in, min_churn) with per-axis score contributions |
| Reading to understand a file          | `get_file_summary` or `get_editing_context` |
| Reading multiple files to trace calls | `get_call_chain` / `get_callers`         |
| Guessing an import path              | `find_import_path`                       |
| Reading to check a function signature | `get_symbol_signature`                   |
| 5-10 calls to explore for a task      | `smart_context` (one call)               |

### Impact Analysis and Safety

| Instead of...                         | Use...                                   |
|---------------------------------------|------------------------------------------|
| Reading files to assess change scope  | `explain_change_impact` (includes cross-community warnings) |
| Guessing which tests to run           | `get_test_targets`                       |
| Manual dependency ordering            | `get_edit_plan`                          |
| Hoping signature changes are safe     | `verify_change` — checks callers and interface implementors |
| Manually checking team conventions    | `check_guards` — evaluates guard rules from .gortex.yaml |
| Wondering if a new dep creates a cycle| `analyze` with `kind: "would_create_cycle"` — checks before you add it |

### Code Quality and Analysis

| Instead of...                         | Use...                                   |
|---------------------------------------|------------------------------------------|
| Manually hunting unused code          | `analyze` with `kind: "dead_code"` — zero incoming edges (excludes entry points, tests, exports) |
| Guessing which symbols are over-coupled| `analyze` with `kind: "hotspots"` — ranks by fan-in, fan-out, community crossings |
| Manually scanning for circular deps   | `analyze` with `kind: "cycles"` — Tarjan's SCC with severity classification |
| Checking if the index is stale        | `index_health` — health score, parse failures, stale files |
| Wondering what changed this session   | `get_symbol_history` — modification counts, flags churning (3+ edits) |

### Code Generation and Editing

| Instead of...                         | Use...                                   |
|---------------------------------------|------------------------------------------|
| Reading files to learn a pattern      | `suggest_pattern`                        |
| Manually scaffolding from a pattern   | `scaffold` — generates code, wiring, and test stubs from an example |
| Sequencing multi-file edits yourself  | `batch_edit` — applies edits in dependency order, re-indexes between steps |
| Reading a diff without graph context  | `diff_context` — enriches git diff with callers, callees, community, risk |
| Guessing what context you need next   | `prefetch_context` — predicts needed symbols from task + recent activity |

### Multi-Repo Management

| Instead of...                         | Use...                                   |
|---------------------------------------|------------------------------------------|
| Manually adding a repo to config      | `track_repository` — indexes immediately, persists to config |
| Manually removing a repo from config  | `untrack_repository` — evicts nodes/edges, persists to config |
| Wondering which project is active     | `get_active_project` — returns project name and repo list |
| Switching project context             | `set_active_project` — re-scopes all subsequent queries |
| Scoping a query to one repo           | Pass `repo` param to `search_symbols`, `find_usages`, etc. |
| Scoping a query to a project          | Pass `project` param to any query tool |
| Filtering by reference tag            | Pass `ref` param to any query tool |

## Session workflow

1. Call `graph_stats` to confirm Gortex is running. If `total_nodes` is 0, call `index_repository` with path `"."`.
2. In multi-repo mode, call `get_active_project` to check scope. Use `set_active_project` to switch if needed.
3. For a new task, call `smart_context` with the task description.
4. Before editing any file, call `get_editing_context` first.
5. Before changing a function signature, call `verify_change` to catch contract violations — checks callers across all repos.
6. Before any refactor, call `get_edit_plan` for dependency-ordered file list. Use `batch_edit` to apply atomically.
7. After editing, call `check_guards` to verify team conventions, then `get_test_targets` for tests to run (includes cross-repo test files).
8. Before committing, call `detect_changes` to verify scope. Use `diff_context` for graph-enriched review.
