/**
 * Seki token management helpers
 * Reads from the plugin-scoped storage key (plugin:seki:token)
 */

interface StoredToken {
	token: string
	exp: number
}

/**
 * Check if a Seki token exists in plugin storage
 */
export function hasSekiToken(): boolean {
	try {
		const raw = localStorage.getItem('plugin:seki:token')
		if (!raw) return false
		const parsed = JSON.parse(raw) as StoredToken
		return !!parsed.token
	} catch {
		return false
	}
}

/**
 * Get the Seki token from plugin storage
 */
export function getSekiToken(): string | null {
	try {
		const raw = localStorage.getItem('plugin:seki:token')
		if (!raw) return null
		const parsed = JSON.parse(raw) as StoredToken
		return parsed.token || null
	} catch {
		return null
	}
}
