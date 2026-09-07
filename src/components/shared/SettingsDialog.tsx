import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import * as Dialog from "@radix-ui/react-dialog"
import { Settings, Trash2, Save, RefreshCw, Eye, EyeOff, CheckCircle2, AlertCircle, Send, Bell, BellOff, BellRing } from "lucide-react"
import { IconButton } from "@/components/shared/IconButton"
import { useSettings } from "@/hooks/useSettings"
import { BaseDialog } from "@/components/ui/BaseDialog"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog"
import { sendSystemNotification } from "@/plugins/notifications"

export function SettingsDialog({ showTrigger = true, open: controlledOpen, onOpenChange }: { showTrigger?: boolean, open?: boolean, onOpenChange?: (open: boolean) => void }) {
	const queryClient = useQueryClient()
	const { settings, setDiscordWebhook, updateSettings, isUpdating } = useSettings()
	const [internalOpen, setInternalOpen] = useState(false)
	const open = controlledOpen !== undefined ? controlledOpen : internalOpen
	const setOpen = onOpenChange || setInternalOpen
	const [discordWebhookInput, setDiscordWebhookInput] = useState("")
	const [showDiscordWebhook, setShowDiscordWebhook] = useState(false)
	const [isClearingCache, setIsClearingCache] = useState(false)
	const [confirmWebhook, setConfirmWebhook] = useState(false)
	const [discordTestFeedback, setDiscordTestFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null)
	const [isTestingDiscord, setIsTestingDiscord] = useState(false)
	const [isTestingNotif, setIsTestingNotif] = useState(false)
	const [notifTestFeedback, setNotifTestFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null)

	const handleSaveDiscordWebhook = () => {
		if (discordWebhookInput.trim()) {
			setDiscordWebhook(discordWebhookInput.trim())
			setDiscordWebhookInput("")
		}
	}

	const handleClearDiscordWebhook = () => {
		setDiscordWebhook(null)
	}

	const handleTestDiscordWebhook = async () => {
		if (!settings.discordWebhook) return
		setIsTestingDiscord(true)
		setDiscordTestFeedback(null)
		try {
			const response = await fetch(settings.discordWebhook, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					embeds: [{
						title: 'ReleaseHub — Notificación de prueba',
						description: 'Las notificaciones de Discord funcionan correctamente 🔔',
						color: 0x6366f1,
						timestamp: new Date().toISOString(),
						footer: { text: 'ReleaseHub — Test' },
					}],
				}),
			})
			if (!response.ok) throw new Error(`HTTP ${response.status}`)
			setDiscordTestFeedback({ type: 'success', message: 'Notificación enviada a Discord' })
		} catch {
			setDiscordTestFeedback({ type: 'error', message: 'Error al enviar a Discord' })
		} finally {
			setIsTestingDiscord(false)
			setTimeout(() => setDiscordTestFeedback(null), 4000)
		}
	}

	const handleTestNotification = async () => {
		setIsTestingNotif(true)
		setNotifTestFeedback(null)
		try {
			// Request browser notification permission if needed (for fallback path)
			if ('Notification' in window && Notification.permission === 'default') {
				await Notification.requestPermission().catch(() => {})
			}
			await sendSystemNotification(
				'ReleaseHub — Notificación de prueba',
				'🔔 Las notificaciones del sistema funcionan correctamente',
				false,
				window.location.origin,
			)
			setNotifTestFeedback({ type: 'success', message: 'Notificación enviada' })
		} catch {
			setNotifTestFeedback({ type: 'error', message: 'Error al enviar la notificación' })
		} finally {
			setIsTestingNotif(false)
			setTimeout(() => setNotifTestFeedback(null), 4000)
		}
	}

	const handleClearCache = async () => {
		setIsClearingCache(true)
		try {
			queryClient.clear()
			// Small delay for visual feedback
			await new Promise(resolve => setTimeout(resolve, 500))
		} finally {
			setIsClearingCache(false)
		}
	}

	const handleOpenChange = (newOpen: boolean) => {
		setOpen(newOpen)
		if (newOpen) {
			setDiscordWebhookInput("")
			setShowDiscordWebhook(false)
			setDiscordTestFeedback(null)
			setNotifTestFeedback(null)
		}
	}

	return (
		<>
			{showTrigger && (
				<IconButton
					icon={<Settings className="w-5 h-5" />}
					tooltip="Configuración"
					className="cursor-pointer"
					onClick={(e) => {
						e.stopPropagation();
						e.preventDefault();
						setOpen(true);
					}}
					onPointerDown={(e) => {
						e.stopPropagation();
						e.preventDefault();
						// Blur any focused input to prevent autocomplete
						if (document.activeElement instanceof HTMLElement) {
							document.activeElement.blur();
						}
					}}
					onMouseDown={(e) => {
						e.stopPropagation();
						e.preventDefault();
					}}
				/>
			)}
			<BaseDialog
				open={open}
				onOpenChange={handleOpenChange}
				title={<div className="flex items-center gap-2"><Settings className="w-4 h-4 text-primary" /> <span>Configuración</span></div>}
				description="Panel de configuración técnica y ambiental de ReleaseHub."
				maxWidth="max-w-lg"
			>
				{/* Content */}
				<div className="flex-1 overflow-y-auto space-y-8 py-2 scrollbar-hide">
					{/* Discord Webhook Section */}
					<section className="space-y-4">
						<div className="pb-3 border-b border-border">
							<h3 className="text-xs font-medium text-foreground">Notificaciones Discord</h3>
							<p className="text-xs font-medium text-muted-foreground mt-1">
								Canal global de eventos y alertas técnicas
							</p>
						</div>

						{settings.discordWebhook ? (
							<div className="space-y-3">
								<div className="bg-muted/30 border border-border rounded-md p-4 space-y-2">
									<div className="flex items-center gap-2">
										<div className="w-1.5 h-1.5 rounded-full bg-success " />
										<span className="text-xs font-medium text-success">Webhook configurado</span>
									</div>
									<p className="text-xs font-mono text-muted-foreground break-all leading-relaxed">
										{settings.discordWebhook.slice(0, 50)}...
									</p>
								</div>

								<div className="flex gap-2">
									<button
										type="button"
										onClick={handleTestDiscordWebhook}
										disabled={isTestingDiscord}
										className="flex items-center justify-center gap-2 text-xs font-medium bg-muted hover:bg-muted/80 px-4 py-2 rounded-md border border-border transition-all flex-1 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-primary/30"
									>
										{isTestingDiscord ? (
											<>
												<RefreshCw className="w-3.5 h-3.5 animate-spin" />
												<span>Enviando...</span>
											</>
										) : (
											<>
												<Send className="w-3.5 h-3.5" />
												<span>Probar</span>
											</>
										)}
									</button>
									<button
										type="button"
										onClick={() => setConfirmWebhook(true)}
										className="flex items-center justify-center gap-2 text-xs font-medium text-destructive hover:bg-destructive/10 px-4 py-2 rounded-md border border-transparent hover:border-destructive/40 transition-all"
									>
										<Trash2 className="w-3.5 h-3.5" />
									</button>
								</div>

								{discordTestFeedback && (
									<div className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium ${discordTestFeedback.type === 'success' ? 'bg-success/10 text-success border border-success/30' : 'bg-destructive/10 text-destructive border border-destructive/30'}`}>
										{discordTestFeedback.type === 'success' ? <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />}
										<span>{discordTestFeedback.message}</span>
									</div>
								)}
							</div>
						) : (
							<div className="space-y-1.5">
								<label htmlFor="discord-webhook" className="text-xs font-medium text-muted-foreground ml-1">URL del Webhook</label>
								<div className="flex gap-2">
									<div className="relative flex-1">
										<input
											id="discord-webhook"
											type={showDiscordWebhook ? "text" : "password"}
											value={discordWebhookInput}
											onChange={(e) => setDiscordWebhookInput(e.target.value)}
											placeholder="https://discord.com/api/webhooks/..."
											className="w-full px-3 py-2 pr-10 text-xs bg-muted/30 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"
										/>
										<button
											type="button"
											onClick={() => setShowDiscordWebhook(!showDiscordWebhook)}
											className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
											aria-label={showDiscordWebhook ? "Ocultar webhook" : "Mostrar webhook"}
										>
											{showDiscordWebhook ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
										</button>
									</div>
									<button
										type="button"
										onClick={handleSaveDiscordWebhook}
										disabled={!discordWebhookInput.trim() || isUpdating}
										className="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-primary text-primary-foreground rounded-lg hover:opacity-90 disabled:opacity-50 transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
									>
										<Save className="w-3.5 h-3.5" />
										Guardar
									</button>
								</div>
							</div>
						)}
					</section>

				{/* System Notifications Section */}
				<section className="space-y-4">
					<div className="pb-3 border-b border-border">
						<h3 className="text-xs font-medium text-foreground">Notificaciones del Sistema</h3>
						<p className="text-xs font-medium text-muted-foreground mt-1">
							Alertas nativas del sistema operativo para todos los plugins
						</p>
					</div>

					<div className="flex items-center justify-between">
						<div className="flex items-center gap-2">
							{settings.systemNotificationsEnabled ? (
								<Bell className="w-4 h-4 text-primary" />
							) : (
								<BellOff className="w-4 h-4 text-muted-foreground" />
							)}
							<span className="text-sm font-medium">Notificaciones del sistema</span>
						</div>
						<button
							type="button"
							role="switch"
							aria-checked={settings.systemNotificationsEnabled}
							aria-label="Notificaciones del sistema"
							onClick={() => updateSettings({ systemNotificationsEnabled: !settings.systemNotificationsEnabled })}
							className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${settings.systemNotificationsEnabled ? 'bg-primary' : 'bg-muted'} focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none focus-visible:ring-offset-1`}
						>
							<span
								className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${settings.systemNotificationsEnabled ? 'translate-x-5' : 'translate-x-1'}`}
							/>
						</button>
					</div>
					<p className="text-xs font-medium text-muted-foreground ml-1">
						Cuando están activadas, los plugins pueden enviar notificaciones nativas del sistema operativo. Por defecto: activadas.
					</p>

					<div className="flex items-center gap-3">
						<button
							type="button"
							onClick={handleTestNotification}
							disabled={isTestingNotif || !settings.systemNotificationsEnabled}
							className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 rounded"
						>
							{isTestingNotif ? (
								<RefreshCw className="w-3 h-3 animate-spin" />
							) : (
								<BellRing className="w-3 h-3" />
							)}
							<span>Probar notificación</span>
						</button>

						{notifTestFeedback && (
							<span className={`text-xs font-medium ${notifTestFeedback.type === 'success' ? 'text-success' : 'text-destructive'}`}>
								{notifTestFeedback.message}
							</span>
						)}
					</div>
				</section>
				{/* Clear Cache Section */}
					<section className="space-y-4">
						<div className="pb-3 border-b border-border">
							<h3 className="text-xs font-medium text-foreground">Gestión de Datos</h3>
							<p className="text-xs font-medium text-muted-foreground mt-1">
								Invalidación de caché y resincronización global
							</p>
						</div>

						<button
							type="button"
							onClick={handleClearCache}
							disabled={isClearingCache}
							className="flex items-center justify-center gap-2 text-xs font-medium bg-muted hover:bg-muted/80 px-4 py-3 rounded-md border border-border transition-all w-full disabled:opacity-50 group focus:outline-none focus:ring-2 focus:ring-primary/30"
						>
							{isClearingCache ? (
								<>
									<RefreshCw className="w-4 h-4 animate-spin text-primary" />
									<span>Purgando Registros...</span>
								</>
							) : (
								<>
									<RefreshCw className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
									<span>Limpiar Caché Global</span>
								</>
							)}
						</button>
					</section>
				</div>

				{/* Footer */}
				<div className="mt-8 pt-4 border-t border-border flex-shrink-0">
					<Dialog.Close asChild>
						<button className="w-full px-4 py-2.5 text-xs font-medium bg-muted text-foreground rounded-lg hover:bg-muted/80 transition-all border border-border focus:outline-none focus:ring-2 focus:ring-primary/30">
							Finalizar
						</button>
					</Dialog.Close>
				</div>
			</BaseDialog>

			<ConfirmDialog
				open={confirmWebhook}
				onOpenChange={setConfirmWebhook}
				onConfirm={handleClearDiscordWebhook}
				title="¿Eliminar webhook de Discord?"
				description="Se eliminará la URL del webhook configurado. Las notificaciones de promociones y freezes dejarán de enviarse."
				variant="destructive"
				actions={{ confirmText: "Sí, eliminar", cancelText: "Cancelar" }}
			/>
		</>
	)
}
