/**
 * Seki Plugin — Entry point.
 *
 * Self-contained:
 * - isAvailable(): checks if a valid Seki token exists (localStorage or CLI)
 * - render(): renders the monitor if available, null otherwise
 *
 * The plugin mounts in the 'repo' slot at the 'header' position.
 * The rest of the app does not know this plugin exists.
 */

import type { Plugin, RepoPluginProps } from '../types'
import { checkSekiTokenAvailable } from './token'
import { SekiPluginMonitor } from './monitor'

const sekiPlugin: Plugin<RepoPluginProps> = {
	id: 'seki',
	slot: 'repo',
	position: 'header',
	isAvailable: checkSekiTokenAvailable,
	render: (props) => <SekiPluginMonitor {...props} />,
}

export default sekiPlugin
