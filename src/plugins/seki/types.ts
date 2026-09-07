/**
 * Seki Pipeline Types
 * Module-specific types for Seki. No multi-provider abstraction.
 */

export type SekiPipelineState =
	| 'IDLE'
	| 'STARTED'
	| 'RUNNING'
	| 'COMPLETED'
	| 'FAILED'
	| 'CANCELLED'
	| 'SUCCESS'
	| 'WARN'

export interface SekiPipelineEvent {
	id: string
	/** Full event name (e.g. "validation: jira") */
	name?: string
	/** Short label for display (e.g. "bff", "jira") */
	label?: string
	state: SekiPipelineState
	startedAt?: string
	completedAt?: string
	duration?: number
	markdown?: string
	subevents?: SekiPipelineEvent[]
	/** Deploy URL extracted from markdown (if any) */
	deployUrl?: string
}

/** Pipeline stage with preserved hierarchy (events → subevents) */
export interface SekiStage {
	id: string
	label: string
	state: SekiPipelineState
	startedAt?: string
	completedAt?: string
	subevents: SekiPipelineEvent[]
}

export interface SekiPipelineData {
	/** Unique pipeline run identifier */
	id: string
	/** Code reference (commit hash or tag) */
	ref: string
	/** Reference type */
	refType: 'COMMIT' | 'TAG'
	/** Current pipeline state */
	state: SekiPipelineState
	/** When the pipeline started */
	startedAt?: string
	/** When the pipeline completed */
	completedAt?: string
	/** Pipeline events/steps (legacy, flattened) */
	events: SekiPipelineEvent[]
	/** Pipeline stages with preserved hierarchy */
	stages?: SekiStage[]
	/** External URL to view the pipeline in the provider UI */
	externalUrl?: string
	/** Commit metadata */
	commit?: {
		message?: string
		author?: string
		avatar?: string
	}
	/** Last update timestamp */
	updatedAt: string
	/** Error markdown from the failed pipeline (if state is FAILED) */
	errorMarkdown?: string
	/** Extracted root cause of failure (1-2 lines, for inline display) */
	failureSummary?: string
	/** Suggested corrective action (1 line) */
	failureAction?: string
}

// UI Component Types

export type MetaPart = {
	id: string
	node: React.ReactNode
}
