/**
 * Seki Monitor Wrapper — Bridge between the plugin system and the existing component.
 *
 * This wrapper:
 * 1. Gets the token via the plugin (useSekiToken)
 * 2. Renders staging + production side-by-side in a single slot
 * 3. Extracts deploy URLs from pipeline data and registers health endpoints via pluginAPI
 * 4. Provides a refresh action
 *
 * Notifications are emitted by the plugin via the shared sendSystemNotification.
 * The app decides whether to show them via the global systemNotificationsEnabled setting.
 */

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { SekiPipelineMonitorData } from './components'
import { extractRoutes } from './utils'
import type { SekiPipelineEvent } from './types'
import { useSekiToken } from './token'
import { useSekiPipelinesByEnv } from './hooks/useSekiPipelinesByEnv'
import { pluginAPI } from '../registry'
import type { RepoPluginProps } from '../types'

/** Detects environment based on URL or refType */
function detectEnvironment(url: string, isTag: boolean): 'staging' | 'production' {
	if (isTag) return 'production'
	if (url.includes('-stag.') || url.includes('staging') || url.includes('.stag.')) return 'staging'
	if (url.includes('seki-prod') || url.includes('prod.')) return 'production'
	return 'staging'
}

/** Extracts service name from URL */
function extractServiceName(url: string): string {
	try {
		const urlObj = new URL(url)
		const pathParts = urlObj.pathname.split('/').filter(Boolean)
		if (pathParts.includes('api')) {
			const apiIndex = pathParts.indexOf('api')
			if (pathParts[apiIndex + 1]) return pathParts[apiIndex + 1]
			if (apiIndex > 0) return pathParts[apiIndex - 1]
		}
		if (pathParts.length > 0) return pathParts[pathParts.length - 1]
		return '/'
	} catch {
		return 'unknown'
	}
}

export function SekiPluginMonitor({ org, repo }: RepoPluginProps) {
	const { data: tokenData } = useSekiToken()
	const registeredRef = useRef<Set<string>>(new Set())
	const [isRefreshing, setIsRefreshing] = useState(false)

	// Fetch pipeline data via the shared hook (unified query key + smart polling)
	const { data: pipelineData, refetch } = useSekiPipelinesByEnv({
		org,
		repo,
		enabled: !!tokenData?.token,
	})

	// Register health endpoints via pluginAPI (decoupled from /health)
	useEffect(() => {
		if (!pipelineData) return

		const product = `${org}/${repo}`
		const allEvents: SekiPipelineEvent[] = []

		if (pipelineData.staging) {
			allEvents.push(
				...pipelineData.staging.events,
				...(pipelineData.staging.stages?.flatMap((s) => s.subevents) ?? []),
			)
		}
		if (pipelineData.production) {
			allEvents.push(
				...pipelineData.production.events,
				...(pipelineData.production.stages?.flatMap((s) => s.subevents) ?? []),
			)
		}

		const urls = extractRoutes(allEvents)
		for (const url of urls) {
			const id = `${product}:${url}`
			if (registeredRef.current.has(id)) continue
			registeredRef.current.add(id)

			pluginAPI.registerHealthEndpoint({
				product,
				service: extractServiceName(url),
				url,
				environment: detectEnvironment(url, true),
			})
		}
	}, [pipelineData, org, repo])

	const handleRefresh = async () => {
		setIsRefreshing(true)
		await refetch()
		setIsRefreshing(false)
	}

	// No token or no data → silent null
	if (!tokenData?.token) return null
	if (!pipelineData) return null
	if (!pipelineData.staging && !pipelineData.production) return null

	// Side-by-side: staging | production with spacing (no divider)
	return (
		<div className="space-y-3">
			<div className="flex justify-end items-center gap-1">
				<button
					type="button"
					onClick={handleRefresh}
					disabled={isRefreshing}
					className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-50"
					aria-label="Refrescar pipeline"
				>
					<RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
					Refrescar
				</button>
			</div>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
				{pipelineData.staging && (
					<SekiPipelineMonitorData
						data={{ staging: pipelineData.staging, production: null }}
					/>
				)}
				{pipelineData.production && (
					<SekiPipelineMonitorData
						data={{ staging: null, production: pipelineData.production }}
					/>
				)}
			</div>
		</div>
	)
}
