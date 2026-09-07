/**
 * JWT utility functions (pure, no React state)
 *
 * The useToken hook was removed. Seki token management is now handled
 * by the plugin system (src/plugins/seki/token.ts). These pure functions
 * remain because they are used by diffEngine, DiffViewer, and curlParser.
 */

import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import 'dayjs/locale/es'

dayjs.extend(relativeTime)
dayjs.locale('es')

interface JWTPayload {
	exp?: number
	iat?: number
	[key: string]: unknown
}

/**
 * Decodes a JWT token without verification (for exp check only)
 */
export function decodeJWT(token: string): JWTPayload | null {
	try {
		const parts = token.split('.')
		if (parts.length !== 3) return null

		const payload = parts[1]
		const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
		const paddedBase64 = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=')

		const binaryString = atob(paddedBase64)
		const bytes = new Uint8Array(binaryString.length)
		for (let i = 0; i < binaryString.length; i++) {
			bytes[i] = binaryString.charCodeAt(i)
		}
		const decoded = new TextDecoder().decode(bytes)

		return JSON.parse(decoded) as JWTPayload
	} catch {
		return null
	}
}

/**
 * Checks if a JWT token is expired
 */
export function isTokenExpired(token: string): boolean {
	const payload = decodeJWT(token)
	if (!payload || !payload.exp) return false

	const now = Math.floor(Date.now() / 1000)
	return payload.exp < now
}

/**
 * Gets formatted expiration date from token
 */
export function getExpirationDate(token: string): string | null {
	const payload = decodeJWT(token)
	if (!payload || !payload.exp) return null

	const expDate = dayjs.unix(payload.exp)

	return expDate.fromNow()
}
