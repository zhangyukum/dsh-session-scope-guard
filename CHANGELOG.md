# Changelog

## 1.0.0 — 2026-12-29

- First release: **session scope guard** for multi-conversation DSH setups.
- System prompt (order 48, before taskbar-reminder 49): red-dot priority is scoped to the current conversation; tasks belonging to other conversations are never executed here; auto-injected cross-project memories are reference only; "继续" continues the current topic.
- Three read-only tools: `scope_check` (OWN / GLOBAL / OTHER / UNKNOWN by task_id or text), `scope_tasks` (only current/global tasks + count of other sessions' red tasks), `scope_next` (next red task of current session/global only).
- Does not modify taskbar data, does not delete files.
- Desensitized README (no machine-specific paths or personal example task ids).
