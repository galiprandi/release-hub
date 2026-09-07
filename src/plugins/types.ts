/**
 * Plugin System Types
 *
 * Each plugin is self-contained: it manages its own lifecycle,
 * availability detection, and rendering. The rest of the app
 * does not know which plugins exist or which are loaded.
 */

import type { ReactNode } from 'react'

/** Module/view where the plugin mounts */
export type PluginSlot = 'repo' | 'dashboard'

/** Position within the module: header (top) or footer (bottom) */
export type PluginPosition = 'header' | 'footer'

/** Health endpoint that a plugin can register for the /health module to test */
export interface HealthEndpointRegistration {
	product: string
	service: string
	url: string
	environment: 'staging' | 'production'
}

/**
 * API that the system exposes to plugins.
 * Enables decoupled communication between plugins and core modules.
 */
export interface PluginAPI {
	/**
	 * Registers a health endpoint for the /health module to test.
	 * If /health is not mounted, this is a no-op (silent).
	 */
	registerHealthEndpoint: (endpoint: HealthEndpointRegistration) => void
}

/**
 * Interface that every plugin must implement.
 * Each plugin is a folder under src/plugins/<id>/ with an index.tsx
 * that default-exports an object satisfying this interface.
 */
export interface Plugin<TProps = unknown> {
	/** Unique plugin identifier (e.g. "seki", "pulsar") */
	id: string
	/** Module/view where it mounts */
	slot: PluginSlot
	/** Position within the module */
	position: PluginPosition
	/**
	 * Checks if the plugin can run (valid token, CLI available, etc).
	 * Cached with React Query to avoid running on every render.
	 * If it returns false, the plugin is not rendered (console.warn + null).
	 */
	isAvailable: () => Promise<boolean>
	/**
	 * Renders the plugin component if available.
	 * Receives props from the module where it mounts (e.g. { org, repo }).
	 */
	render: (props: TProps) => ReactNode
}

/** Props received by a plugin mounted in the 'repo' slot */
export interface RepoPluginProps {
	org: string
	repo: string
}
