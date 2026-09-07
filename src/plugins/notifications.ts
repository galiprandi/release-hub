/**
 * Plugin System — Shared system notifications
 *
 * Any plugin can use `sendSystemNotification` to fire native OS notifications.
 * Respects the global `systemNotificationsEnabled` setting (default: true).
 * When disabled, all notifications are silently muted.
 *
 * macOS: uses `terminal-notifier` (with sound, no Script Editor on click).
 *        Falls back to `osascript` if terminal-notifier is not installed.
 * Linux: uses `notify-send`.
 * Final fallback: browser Notification API.
 *
 * A Web Audio beep is always played alongside the OS notification, because
 * OS notification sounds are unreliable (permissions, focus mode, etc).
 */

import { runCommand } from '@/api/exec'

const SETTINGS_KEY = 'releasehub_settings'

/** Reads the global notifications toggle from localStorage (default: true) */
function isSystemNotificationsEnabled(): boolean {
	try {
		const raw = localStorage.getItem(SETTINGS_KEY)
		if (!raw) return true
		const parsed = JSON.parse(raw) as { systemNotificationsEnabled?: boolean }
		return parsed.systemNotificationsEnabled !== false
	} catch {
		return true
	}
}

let audioCtx: AudioContext | null = null

/** Plays a short ascending beep to ensure the user hears the notification */
function playNotificationSound(isError: boolean = false): void {
	try {
		if (!audioCtx) {
			audioCtx = new AudioContext()
		}
		if (audioCtx.state === 'suspended') {
			audioCtx.resume()
		}

		const osc = audioCtx.createOscillator()
		const gain = audioCtx.createGain()
		osc.connect(gain)
		gain.connect(audioCtx.destination)

		if (isError) {
			// Descending double beep for errors
			osc.frequency.setValueAtTime(660, audioCtx.currentTime)
			osc.frequency.setValueAtTime(440, audioCtx.currentTime + 0.15)
			gain.gain.setValueAtTime(0.3, audioCtx.currentTime)
			gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4)
			osc.start()
			osc.stop(audioCtx.currentTime + 0.4)
		} else {
			// Ascending beep for success
			osc.frequency.setValueAtTime(660, audioCtx.currentTime)
			osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15)
			gain.gain.setValueAtTime(0.25, audioCtx.currentTime)
			gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3)
			osc.start()
			osc.stop(audioCtx.currentTime + 0.3)
		}
	} catch {
		// AudioContext may not be available
	}
}

/**
 * Sends a native OS notification + plays a Web Audio beep.
 * Silently does nothing if global notifications are disabled.
 * @param title Notification title
 * @param body Notification body text
 * @param isError When true, plays a descending error beep instead of success
 * @param url Optional URL to open when the user clicks the notification
 */
export async function sendSystemNotification(
	title: string,
	body: string,
	isError: boolean = false,
	url?: string,
): Promise<void> {
	if (typeof window === 'undefined') return
	if (!isSystemNotificationsEnabled()) return

	// Always play the beep — OS notification sounds are unreliable
	playNotificationSound(isError)

	const isMac = navigator.userAgent.includes('Mac')
	const safeTitle = title.replace(/"/g, '\\"')
	const safeBody = body.replace(/"/g, '\\"')

	if (isMac) {
		// Try terminal-notifier first (supports -open URL for click action)
		try {
			const args = [
				'terminal-notifier',
				'-title', title,
				'-message', body,
				'-sound', 'default',
				'-group', 'releasehub',
			]
			if (url) {
				args.push('-open', url)
			}
			await runCommand(args)
			return
		} catch {
			// terminal-notifier not installed or failed — fallback to osascript
		}

		try {
			await runCommand([
				'osascript',
				'-e',
				`display notification "${safeBody}" with title "${safeTitle}" sound name "Glass"`,
			])
			return
		} catch {
			// osascript failed — fallback to browser Notification API
		}
	} else {
		try {
			await runCommand(['notify-send', title, body])
			return
		} catch {
			// notify-send failed — fallback to browser Notification API
		}
	}

	// Final fallback: browser Notification API (supports click via onclick)
	if ('Notification' in window && Notification.permission === 'granted') {
		try {
			const n = new Notification(title, { body })
			if (url) {
				n.onclick = () => {
					window.focus()
					window.open(url, '_blank')
				}
			}
		} catch {
			// non-critical
		}
	}
}
