# Plugin System — AGENTS.md

## Architecture

Each plugin is a **self-contained folder** under `src/plugins/<id>/`. The plugin system (`registry.ts`, `PluginSlot.tsx`, `types.ts`) lives in the parent `src/plugins/` directory and is the only bridge between plugins and the rest of the application.

**Key principle:** the rest of the app does not know which plugins exist. It only renders `<PluginSlot slot="..." position="..." props={...} />` and the system resolves which plugins to mount.

## Self-containment rules

A plugin is self-contained if and only if:

1. **All plugin-specific code lives inside `src/plugins/<id>/`.** This includes types, API clients, adapters, hooks, components, token management, storage helpers, tests, and dev mocks. No plugin-specific file may live in `src/api/`, `src/utils/`, `src/hooks/`, or any other shared directory.

2. **Imports are either internal (relative) or shared-framework.** Allowed external imports:
   - `react`, `@tanstack/react-query`, `lucide-react`, and other third-party libraries.
   - `@/lib/*` (shared utilities like dayjs).
   - `@/components/ui/*` and `@/components/shared/*` (shared UI primitives).
   - `@/api/exec` (shared command execution for CLI integrations).
   - `../types`, `../registry` (the plugin system itself).

   **Forbidden:** importing from `@/api/<plugin-name>`, `@/utils/<plugin-name>`, `@/hooks/<plugin-name>`, or any other plugin-specific path outside the plugin folder.

3. **Storage is plugin-scoped.** All localStorage keys must be prefixed with `plugin:<id>:`. Example: `plugin:seki:token`. No plugin may read from or write to `releasehub_settings` or any other global settings key.

4. **No global settings pollution.** A plugin must not add plugin-specific fields to `useSettings` or `SettingsDialog`. The only exception is shared cross-plugin settings like `systemNotificationsEnabled`, which the plugin system owns and all plugins respect via `sendSystemNotification`.

5. **Tests live next to the code.** Test files (`.test.ts` / `.test.tsx`) are co-located inside the plugin folder, following the project convention.

## Graceful degradation rules

A plugin that is not available must **never error, crash, or break the page**. It must fail silently and return `null`.

1. **`isAvailable()` is the gate.** It runs once (cached 60s via React Query). If it returns `false`, `PluginSlot` logs a `console.warn` and renders `null`. The page continues normally.

2. **`isAvailable()` must never throw.** Wrap all checks (token validation, CLI detection, localStorage reads) in try/catch. Return `false` on any failure.

3. **`render()` must handle missing data gracefully.** If the token is missing, the API returns an error, or data is empty, the plugin renders `null` — not an error state, not a loading spinner, not a crash.

4. **No uncaught promise rejections.** All async operations (fetch, CLI execution) must catch errors internally and return `null` or a safe default.

5. **No console errors on normal operation.** A plugin that is not configured or not available should produce at most a single `console.warn` from `PluginSlot`. API errors, token errors, and similar must be caught and swallowed silently.

## Required folder structure

```
src/plugins/<id>/
  index.tsx              # Entry point: exports default Plugin object
  monitor.tsx            # Main render component (or equivalent)
  token.ts               # Token acquisition + cache (if applicable)
  tokenStorage.ts        # Token storage read/write helpers (if applicable)
  notifications.ts       # Plugin-scoped notification state (if applicable)
  api.ts                 # API client (plugin-specific HTTP)
  api.type.ts            # API response types
  adapter.ts             # Transform API data to internal model
  types.ts               # Internal domain types
  utils.ts               # Pure utility functions
  components/
    index.ts             # Re-exports
    <Component>.tsx      # UI components
  hooks/
    use<Hook>.ts         # React Query hooks
  dev/
    mock.json            # Mock data for dev preview route
    mockData.ts          # Mock helpers
  *.test.ts              # Co-located tests
```

Not all files are required. A minimal plugin needs only `index.tsx` with a valid `Plugin` export. Add files as the plugin grows.

## Creating a new plugin

1. **Create the folder:** `src/plugins/<id>/`

2. **Write `index.tsx`:**
   ```tsx
   import type { Plugin, RepoPluginProps } from '../types'

   const myPlugin: Plugin<RepoPluginProps> = {
     id: 'my-plugin',
     slot: 'repo',
     position: 'header',
     isAvailable: async () => {
       try {
         // Check token, CLI, or any prerequisite
         return true
       } catch {
         return false
       }
     },
     render: (props) => <MyMonitor {...props} />,
   }

   export default myPlugin
   ```

3. **Register in `src/plugins/registry.ts`:**
   ```ts
   import myPlugin from './my-plugin'

   export const plugins: Plugin[] = [
     sekiPlugin as Plugin,
     myPlugin as Plugin,
   ]
   ```

4. **Mount in the route:** Add `<PluginSlot slot="repo" position="header" props={{ org, repo }} />` where the plugin should appear. The slot is already wired in `src/routes/github/$org.$repo.tsx`.

5. **Verify self-containment:** Run `grep -r "from '@/" src/plugins/<id>/` and confirm every match is a shared-framework import (not plugin-specific code from outside the folder).

6. **Verify graceful degradation:** Disable the plugin (remove token, break CLI) and confirm the page renders without errors.

## Plugin API

The `pluginAPI` object (imported from `../registry`) provides:

- `registerHealthEndpoint(endpoint)`: Registers a health endpoint for the `/health` page to test. No-op if `/health` is not mounted. Uses localStorage + custom event for decoupled communication.

## Shared utilities

The plugin system provides shared utilities that any plugin can import from `../notifications`:

- `sendSystemNotification(title, body)`: Sends a native OS notification.
  - macOS: uses `terminal-notifier` (with sound, no Script Editor on click). Falls back to `osascript` with `sound name "Glass"`.
  - Linux: uses `notify-send`.
  - Final fallback: browser Notification API (requires permission).
  - Any plugin can use this to fire system notifications without reimplementing OS detection or command execution.

Example:
```ts
import { sendSystemNotification } from '../notifications'

await sendSystemNotification('Deploy started', 'my-org/my-repo — Staging inició')
```

## Reference implementation

`src/plugins/seki/` is the reference self-contained plugin. It owns:
- Token acquisition (CLI + localStorage cache)
- Token storage helpers
- API client + types
- Data adapter
- Pipeline monitor components
- Health monitor hooks
- Deploy notifications (plugin-scoped toggle + storage)
- Dev mocks
- Co-located tests

No Seki-specific code exists outside `src/plugins/seki/`.
