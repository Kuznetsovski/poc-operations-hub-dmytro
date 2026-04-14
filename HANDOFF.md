## Project Handoff

This package is prepared to be opened in another Cursor workspace and run locally.

### Stack

- React
- TypeScript
- Vite
- AG Grid Enterprise
- Bun lockfile included

### Run locally

```bash
bun install
bun run dev
```

### Validate

```bash
bun run build
```

### Notes

- `node_modules` and `dist` are intentionally excluded from the shared archive.
- Local secret files were intentionally excluded from the archive.
- The current UI was updated to match the provided Figma direction while keeping AG Grid logic intact.
- The left sidebar is fixed to `256px`.

### Main files changed

- `src/App.tsx`
- `src/index.css`
