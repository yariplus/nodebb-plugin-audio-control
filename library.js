// nodebb-plugin-audio-control

const Settings   = require.main.require('./src/settings')
const Sockets    = require.main.require('./src/socket.io/index')
const SioAdmin   = require.main.require('./src/socket.io/admin')
const routeHelpers = require.main.require('./src/routes/helpers')

let settings = {}

exports.load = ({app, router, middleware}) => { return new Promise((resolve, reject) => {
	const render = (req, res, next) => res.render('admin/plugins/audio-control', { title: 'Audio Control' })

	routeHelpers.setupAdminPageRoute(router, '/admin/plugins/audio-control', render)
	router.get('/audio-control/config', (req, res) => res.status(200))

	const defaultSettings = { 'source': '', 'type': 'file' }

	settings = new Settings('audio-control', '0.0.1', defaultSettings)

	SioAdmin.settings.syncAudioControl = function () {
		settings.sync(function () {
			// To everyone connected, guests included.
			Sockets.server.emit('audioUpdate', playerConfig())
		})
	}

	resolve()
})}

function playerConfig () {
	return {
		source: String(settings.get('source') || ''),
		stream: settings.get('type') === 'stream',
	}
}

// The player reads its source from the page's config, so it also works for
// guests, who cannot be sent a message of their own over the socket.
exports.configGet = async (config) => {
	config.audioControl = playerConfig()

	return config
}

exports.adminHeader = (header) => { return new Promise((resolve, reject) => {
	header.plugins.push({
		"route": '/plugins/audio-control',
		"icon": 'fa-volume-up',
		"name": 'Audio Control',
	})

	resolve(header)
})}

exports.addNavigation = (header) => { return new Promise((resolve, reject) => {
	header.push({
		'id': 'navplayer',
		'class': '',
		'route': "#",
		'text': 'Audio Control',
		'title': '',
		'iconClass': 'fa-music',
	})

	resolve(header)
})}


