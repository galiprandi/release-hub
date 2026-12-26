/**
 * useSekiDeployNotifications
 * Observes the React Query cache for Seki pipeline queries and fires
 * system notifications when a deployment starts or ends.
 *
 * The app's global systemNotificationsEnabled setting controls whether
 * notifications are actually shown. This hook always emits; the shared
 * sendSystemNotification decides whether to display them.
 *
 * Does not duplicate network calls: subscribes to the existing query cache.
 */

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { SekiPipelinesByEnv } from '@/plugins/seki/adapter'
import type { SekiPipelineState } from '@/plugins/seki/types'
import { sendSystemNotification } from '@/plugins/notifications'

const ACTIVE_STATES: SekiPipelineState[] = ['STARTED', 'RUNNING']
const TERMINAL_STATES: SekiPipelineState[] = ['COMPLETED', 'SUCCESS', 'FAILED', 'CANCELLED']

interface RepoEnvState {
	staging: SekiPipelineState
	production: SekiPipelineState
}

interface UseSekiDeployNotificationsOptions {
	/** Repos in "org/repo" format to monitor */
	repos: string[]
}

export function useSekiDeployNotifications({
	repos,
}: UseSekiDeployNotificationsOptions) {
	const queryClient = useQueryClient()
	const reposRef = useRef(repos)
	useEffect(() => {
		reposRef.current = repos
	}, [repos])
	const prevStatesRef = useRef<Map<string, RepoEnvState>>(new Map())

	useEffect(() => {
		if (typeof window === 'undefined' || !('Notification' in window)) return

		// Request permission if not yet granted or denied
		if (Notification.permission === 'default') {
			Notification.requestPermission().catch(() => {})
		}

		const unsubscribe = queryClient
			.getQueryCache()
			.subscribe((event) => {
				// Only react to data updates
				if (event.type !== 'updated') return

				const queryKey = event.query.queryKey as readonly unknown[]
				if (queryKey[0] !== 'plugin:seki:pipeline') return

				const org = queryKey[1] as string | undefined
				const repo = queryKey[2] as string | undefined
				if (!org || !repo) return

				const fullName = `${org}/${repo}`
				if (!reposRef.current.includes(fullName)) return

				const data = event.query.state.data as SekiPipelinesByEnv | undefined
				if (!data) return

				const currentStaging = data.staging?.state ?? 'IDLE'
				const currentProd = data.production?.state ?? 'IDLE'

				const prev = prevStatesRef.current.get(fullName)

				// First observation: initialize without firing notifications
				if (!prev) {
					prevStatesRef.current.set(fullName, {
						staging: currentStaging,
						production: currentProd,
					})
					return
				}

				const transitions: Array<{
					env: 'staging' | 'production'
					type: 'started' | 'completed' | 'failed'
				}> = []

				// Staging: IDLE/terminal → STARTED/RUNNING
				if (
					!ACTIVE_STATES.includes(prev.staging) &&
					ACTIVE_STATES.includes(currentStaging)
				) {
					transitions.push({ env: 'staging', type: 'started' })
				}
				// Staging: STARTED/RUNNING → terminal
				if (
					ACTIVE_STATES.includes(prev.staging) &&
					TERMINAL_STATES.includes(currentStaging)
				) {
					transitions.push({
						env: 'staging',
						type:
							currentStaging === 'FAILED' || currentStaging === 'CANCELLED'
								? 'failed'
								: 'completed',
					})
				}

				// Production: IDLE/terminal → STARTED/RUNNING
				if (
					!ACTIVE_STATES.includes(prev.production) &&
					ACTIVE_STATES.includes(currentProd)
				) {
					transitions.push({ env: 'production', type: 'started' })
				}
				// Production: STARTED/RUNNING → terminal
				if (
					ACTIVE_STATES.includes(prev.production) &&
					TERMINAL_STATES.includes(currentProd)
				) {
					transitions.push({
						env: 'production',
						type:
							currentProd === 'FAILED' || currentProd === 'CANCELLED'
								? 'failed'
								: 'completed',
					})
				}

				for (const t of transitions) {
					const envLabel = t.env === 'staging' ? 'Staging' : 'Production'
					const icon = t.type === 'started' ? '🚀' : t.type === 'completed' ? '✅' : '❌'
					const action =
						t.type === 'started' ? 'inició' : t.type === 'completed' ? 'completó' : 'falló'
					const isError = t.type === 'failed'
					const url = `${window.location.origin}/github/${fullName}`
					sendSystemNotification(`${fullName} — ${envLabel} ${action}`, icon, isError, url).catch(() => {})
				}

				// Update previous state
				prevStatesRef.current.set(fullName, {
					staging: currentStaging,
					production: currentProd,
				})
			})

		return () => {
			unsubscribe()
		}
	}, [queryClient])
}
