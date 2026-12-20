// nodebb-plugin-audio-control

const db         = require.main.require('./src/database')
const meta       = require.main.require('./src/meta')
const Sockets    = require.main.require('./src/socket.io/index')
const SioAdmin   = require.main.require('./src/socket.io/admin')
const routeHelpers = require.main.require('./src/routes/helpers')

const HASH = 'audio-control'

let app

exports.load = async (params) => {
	app = params.app

	const render = (req, res) => res.render('admin/plugins/audio-control', { title: 'Audio Control' })

	routeHelpers.setupAdminPageRoute(params.router, '/admin/plugins/audio-control', render)

	await migrateSettings()

	// The ACP page calls this after saving.
	SioAdmin.settings.syncAudioControl = async function () {
		// To everyone connected, guests included.
		Sockets.server.emit('audioUpdate', await playerConfig())
	}
}

// Up to 0.2.0 the settings were kept as JSON in a "_" field, the format of the
// settings helpers that NodeBB 4.17 removed. Store them as plain fields, the
// way the ACP's settings.load() and settings.save() read and write them.
async function migrateSettings () {
	const stored = await meta.settings.get(HASH)
	if (typeof stored._ !== 'string') {
		return
	}

	let old = {}
	try {
		old = JSON.parse(stored._) || {}
	} catch (err) {
		// Unreadable; start from the defaults.
	}

	await db.deleteObjectFields(`settings:${HASH}`, ['_', 'v'])
	await meta.settings.set(HASH, {
		source: String(old.source || ''),
		type: old.type === 'stream' ? 'stream' : 'file',
		title: String(old.title || ''),
	})
}

// The source setting holds one address per line. More than one is a playlist.
// meta.settings caches the hash and clears the cache on every process when it
// is saved, so reading it each time is cheap and never stale.
async function playerConfig () {
	const settings = await meta.settings.get(HASH)

	return {
		sources: String(settings.source || '').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean),
		stream: settings.type === 'stream',
		title: String(settings.title || '').trim(),
	}
}

// The player reads its sources from the page's config, so it also works for
// guests, who cannot be sent a message of their own over the socket.
exports.configGet = async (config) => {
	config.audioControl = await playerConfig()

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
