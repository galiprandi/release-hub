/**
 * Seki Token — Self-contained acquisition, cache, and validation.
 *
 * Flow:
 * 1. Read token from localStorage (plugin:seki:token)
 * 2. Validate JWT format (3 parts) and expiration (exp)
 * 3. If valid: use it without running the CLI
 * 4. If expired or missing: run `seki auth get --token-only`
 * 5. Persist to localStorage for next startup
 * 6. Cache in React Query for the token's lifetime
 *
 * Silent failures: if everything fails, returns null.
 */

import { useQuery } from '@tanstack/react-query'
import { runCommand } from '@/api/exec'

const STORAGE_KEY = 'plugin:seki:token'

interface StoredToken {
	token: string
	exp: number // unix seconds
}

/** Decodes a JWT payload and extracts exp */
function decodeJwtExp(token: string): number | null {
	try {
		const parts = token.split('.')
		if (parts.length !== 3) return null
		const payload = JSON.parse(
			atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')),
		) as { exp?: number }
		return typeof payload.exp === 'number' ? payload.exp : null
	} catch {
		return null
	}
}

/** Validates that a token has JWT format and is not expired */
function isValidToken(token: string): boolean {
	const exp = decodeJwtExp(token)
	if (!exp) return false
	return exp * 1000 > Date.now()
}

/** Reads token from localStorage */
function readStoredToken(): StoredToken | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as StoredToken
		if (!parsed.token || !parsed.exp) return null
		return parsed
	} catch {
		return null
	}
}

/** Persists token to localStorage */
function writeStoredToken(token: string, exp: number): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, exp }))
	} catch {
		// storage full or unavailable, non-critical
	}
}

/** Runs seki auth get --token-only and validates the result */
async function fetchSekiToken(): Promise<StoredToken | null> {
	try {
		const result = await runCommand([
			'seki',
			'auth',
			'get',
			'--token-only',
		])
		const token = result.stdout.trim()
		if (!token) return null

		const exp = decodeJwtExp(token)
		if (!exp) return null

		writeStoredToken(token, exp)
		return { token, exp }
	} catch {
		return null
	}
}

/**
 * Self-contained hook: acquires and caches the Seki token.
 * - Reads from localStorage first (no CLI)
 * - If expired or missing: runs CLI
 * - Caches in React Query for the token's lifetime
 * - Returns null if everything fails (silent)
 */
export function useSekiToken() {
	return useQuery<StoredToken | null>({
		queryKey: ['plugin:seki:token'],
		queryFn: async () => {
			// 1. Try reading from localStorage
			const stored = readStoredToken()
			if (stored && isValidToken(stored.token)) {
				return stored
			}

			// 2. If not valid, run CLI
			return fetchSekiToken()
		},
		staleTime: 30_000, // revalidate every 30s; token is validated internally
		gcTime: Infinity, // keep cache in memory
		retry: 1,
		refetchOnWindowFocus: false,
	})
}

/** Checks if the Seki token is available (without mounting a component) */
export async function checkSekiTokenAvailable(): Promise<boolean> {
	const stored = readStoredToken()
	if (stored && isValidToken(stored.token)) return true

	const fetched = await fetchSekiToken()
	return fetched !== null
}

/** Returns the current token (for use in adapters) */
export function getSekiPluginToken(): string | null {
	const stored = readStoredToken()
	if (stored && isValidToken(stored.token)) return stored.token
	return null
}
