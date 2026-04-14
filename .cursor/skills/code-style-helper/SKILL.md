---
name: code-style-helper
description: Applies project code style and implementation hygiene for React and TypeScript code. Use when adding features, refactoring, or editing existing files to keep changes consistent, minimal, and readable.
---

# Code Style Helper

## Purpose

Keep code changes consistent with project standards while staying practical and delivery-focused.

## Quick Checklist

- Use clear, specific names for symbols and functions.
- Prefer explicit types at boundaries (props, function params, returns).
- Keep functions/components short and single-purpose.
- Remove unused code and imports in touched files.
- Preserve existing architectural and naming conventions.
- Avoid broad rewrites unless explicitly requested.

## Implementation Guidance

1. Read nearby code and mirror the local style first.
2. Make the smallest change that solves the problem.
3. If logic is tricky, add one short clarifying comment.
4. Validate changed behavior with quick checks when available.

## Output Style

When reporting work:

- State what changed and why.
- List edited file paths.
- Mention validation performed (or what still needs to be run).
