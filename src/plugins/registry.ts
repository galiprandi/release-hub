/**
 * Plugin Registry
 *
 * Central registry of plugins and API for decoupled communication.
 * Plugins use pluginAPI.registerHealthEndpoint to register health
 * endpoints. The bridge (healthBridge.ts) persists them to localStorage
 * and dispatches an event that the health page listens to.
 */

import type { Plugin, PluginAPI, HealthEndpointRegistration } from './types'
import { registerHealthEndpoint } from './healthBridge'
import sekiPlugin from './seki'

/** List of registered plugins. Each plugin is imported from its folder. */
export const plugins: Plugin[] = [
	sekiPlugin as Plugin,
]

/**
 * API that the system exposes to plugins.
 * registerHealthEndpoint is always functional (writes to localStorage
 * via the bridge). The health page listens for changes via custom event.
 */
export const pluginAPI: PluginAPI = {
	registerHealthEndpoint: (endpoint: HealthEndpointRegistration) => {
		registerHealthEndpoint(endpoint)
	},
}
