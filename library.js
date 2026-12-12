// nodebb-plugin-audio-control

const Settings   = require.main.require('./src/settings')
const Sockets    = require.main.require('./src/socket.io/index')
const SioAdmin   = require.main.require('./src/socket.io/admin')
const routeHelpers = require.main.require('./src/routes/helpers')

let settings = {}
let app

exports.load = async (params) => {
	app = params.app

	const render = (req, res) => res.render('admin/plugins/audio-control', { title: 'Audio Control' })

	routeHelpers.setupAdminPageRoute(params.router, '/admin/plugins/audio-control', render)

	const defaultSettings = { 'source': '', 'type': 'file', 'title': '' }

	settings = new Settings('audio-control', '0.0.1', defaultSettings)

	SioAdmin.settings.syncAudioControl = function () {
		settings.sync(function () {
			// To everyone connected, guests included.
			Sockets.server.emit('audioUpdate', playerConfig())
		})
	}
}

// The source setting holds one address per line. More than one is a playlist.
function playerConfig () {
	return {
		sources: String(settings.get('source') || '').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean),
		stream: settings.get('type') === 'stream',
		title: String(settings.get('title') || '').trim(),
	}
}

// The player reads its sources from the page's config, so it also works for
// guests, who cannot be sent a message of their own over the socket.
exports.configGet = async (config) => {
	config.audioControl = playerConfig()

	return config
}

exports.adminHeader = async (header) => {
	header.plugins.push({
		"route": '/plugins/audio-control',
		"icon": 'fa-volume-up',
		"name": 'Audio Control',
	})

	return header
}

exports.addNavigation = async (header) => {
	header.push({
		'id': 'navplayer',
		'class': '',
		'route': "#",
		'text': 'Audio Control',
		'title': '',
		'iconClass': 'fa-music',
	})

	return header
}

exports.getWidgets = async (widgets) => {
	widgets.push({
		widget: 'audio-control',
		name: 'Audio Control',
		description: 'The audio player, with its track title, playlist buttons and volume.',
		content: await app.renderAsync('admin/widgets/audio-control', {}),
	})

	return widgets
}

// The client fills the widget in: see public/js/client.js.
exports.renderWidget = async (widget) => {
	widget.html = await app.renderAsync('widgets/audio-control', {})

	return widget
}
