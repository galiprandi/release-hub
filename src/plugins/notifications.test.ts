import { describe, it, expect, beforeEach, vi } from 'vitest'
import { sendSystemNotification } from './notifications'

// Mock runCommand so no real OS command is executed
vi.mock('@/api/exec', () => ({
	runCommand: vi.fn(),
}))

// Mock Notification API
const mockNotificationConstructor = vi.fn()
vi.stubGlobal('Notification', class MockNotification {
	constructor(title: string, options?: NotificationOptions) {
		mockNotificationConstructor(title, options)
	}
	static permission = 'granted'
	static requestPermission = vi.fn().mockResolvedValue('granted')
})

// Mock AudioContext so playNotificationSound doesn't crash
vi.stubGlobal('AudioContext', class MockAudioContext {
	state = 'running'
	currentTime = 0
	destination = {}
	createOscillator = vi.fn(() => ({
		connect: vi.fn(),
		start: vi.fn(),
		stop: vi.fn(),
		frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
	}))
	createGain = vi.fn(() => ({
		connect: vi.fn(),
		gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
	}))
	resume = vi.fn()
})

// Mock navigator as Mac so terminal-notifier path is used
Object.defineProperty(navigator, 'userAgent', {
	value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
	configurable: true,
})

const { runCommand } = await import('@/api/exec')

function setSetting(enabled: boolean | null): void {
	if (enabled === null) {
		vi.mocked(localStorage.getItem).mockReturnValue(null)
	} else {
		vi.mocked(localStorage.getItem).mockReturnValue(
			JSON.stringify({ systemNotificationsEnabled: enabled }),
		)
	}
}

describe('sendSystemNotification', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(runCommand).mockResolvedValue({ stdout: '', stderr: '', success: true })
		localStorage.clear()
	})

	it('fires a notification when no setting exists (default: enabled)', async () => {
		setSetting(null)

		await sendSystemNotification('Test title', 'Test body')

		expect(runCommand).toHaveBeenCalledTimes(1)
		const args = vi.mocked(runCommand).mock.calls[0][0] as string[]
		expect(args[0]).toBe('terminal-notifier')
		expect(args).toContain('Test title')
		expect(args).toContain('Test body')
	})

	it('fires a notification when systemNotificationsEnabled is explicitly true', async () => {
		setSetting(true)

		await sendSystemNotification('Hello', 'World')

		expect(runCommand).toHaveBeenCalledTimes(1)
		expect((vi.mocked(runCommand).mock.calls[0][0] as string[])[0]).toBe('terminal-notifier')
	})

	it('is muted when systemNotificationsEnabled is false (no command, no browser notification)', async () => {
		setSetting(false)

		await sendSystemNotification('Muted', 'Should not appear')

		expect(runCommand).not.toHaveBeenCalled()
		expect(mockNotificationConstructor).not.toHaveBeenCalled()
	})

	it('falls back to osascript when terminal-notifier fails', async () => {
		setSetting(true)
		vi.mocked(runCommand)
			.mockRejectedValueOnce(new Error('not installed'))
			.mockResolvedValueOnce({ stdout: '', stderr: '', success: true })

		await sendSystemNotification('Fallback', 'Test')

		expect(runCommand).toHaveBeenCalledTimes(2)
		expect((vi.mocked(runCommand).mock.calls[0][0] as string[])[0]).toBe('terminal-notifier')
		expect((vi.mocked(runCommand).mock.calls[1][0] as string[])[0]).toBe('osascript')
	})

	it('falls back to browser Notification API when all commands fail', async () => {
		setSetting(true)
		vi.mocked(runCommand).mockRejectedValue(new Error('all commands fail'))

		await sendSystemNotification('Browser fallback', 'Test')

		expect(runCommand).toHaveBeenCalledTimes(2)
		expect(mockNotificationConstructor).toHaveBeenCalledTimes(1)
		expect(mockNotificationConstructor).toHaveBeenCalledWith('Browser fallback', { body: 'Test' })
	})

	it('does not fire browser notification when muted', async () => {
		setSetting(false)
		vi.mocked(runCommand).mockRejectedValue(new Error('fail'))

		await sendSystemNotification('Muted', 'No fallback either')

		expect(runCommand).not.toHaveBeenCalled()
		expect(mockNotificationConstructor).not.toHaveBeenCalled()
	})

	it('treats invalid JSON in settings as enabled (default)', async () => {
		vi.mocked(localStorage.getItem).mockReturnValue('invalid-json')

		await sendSystemNotification('Default', 'Safe fallback')

		expect(runCommand).toHaveBeenCalledTimes(1)
		expect((vi.mocked(runCommand).mock.calls[0][0] as string[])[0]).toBe('terminal-notifier')
	})
})
