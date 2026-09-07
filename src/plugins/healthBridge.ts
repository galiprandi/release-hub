/**
 * Health Endpoint Bridge
 *
 * Allows plugins to register health endpoints without direct coupling
 * with useHealthMonitor. Writes to the same localStorage key that
 * useHealthMonitor uses and dispatches a custom event so the health page
 * re-renders and picks up the new endpoints.
 */

import { useState, useEffect } from 'react'
import type { HealthEndpointRegistration } from './types'

const HEALTH_STORAGE_KEY = 'seki:health:endpoints:v1'
const HEALTH_EVENT = 'seki:health:endpoints:updated'

interface StoredEndpoints {
	endpoints: HealthEndpoint[]
	version: number
}

interface HealthEndpoint {
	id: string
	product: string
	service: string
	url: string
	environment: 'staging' | 'production'
	lastChecked: string
	isHealthy: boolean | null
	responseTime?: number
	error?: string
	details?: string
}

function readStoredEndpoints(): HealthEndpoint[] {
	try {
		const raw = localStorage.getItem(HEALTH_STORAGE_KEY)
		if (!raw) return []
		const parsed = JSON.parse(raw) as StoredEndpoints
		return parsed.endpoints || []
	} catch {
		return []
	}
}

function writeStoredEndpoints(endpoints: HealthEndpoint[]): void {
	try {
		localStorage.setItem(
			HEALTH_STORAGE_KEY,
			JSON.stringify({ endpoints, version: 1 }),
		)
	} catch {
		// storage full or unavailable
	}
}

/**
 * Registers a health endpoint in localStorage (same format as useHealthMonitor).
 * Dispatches a custom event so the health page re-renders.
 * Avoids duplicates by id.
 */
export function registerHealthEndpoint(
	registration: HealthEndpointRegistration,
): void {
	const id = `${registration.product}:${registration.service}:${registration.environment}`

	const existing = readStoredEndpoints()
	const exists = existing.some((ep) => ep.id === id)
	if (exists) return

	const newEndpoint: HealthEndpoint = {
		id,
		product: registration.product,
		service: registration.service,
		url: registration.url,
		environment: registration.environment,
		lastChecked: new Date().toISOString(),
		isHealthy: null,
	}

	writeStoredEndpoints([...existing, newEndpoint])

	// Dispatch event so the health page re-reads localStorage
	window.dispatchEvent(new CustomEvent(HEALTH_EVENT))
}

/**
 * Hook to listen for health endpoint registrations from plugins.
 * Returns a counter that increments when a new endpoint is registered.
 * Use it as a key to force re-render of content that uses useHealthMonitor.
 */
export function useHealthEndpointSync(): number {
	const [syncCounter, setSyncCounter] = useState(0)

	useEffect(() => {
		const handler = () => setSyncCounter((c) => c + 1)
		window.addEventListener(HEALTH_EVENT, handler)
		return () => window.removeEventListener(HEALTH_EVENT, handler)
	}, [])

	return syncCounter
}
