// nodebb-plugin-audio-control

const db         = require.main.require('./src/database')
const meta       = require.main.require('./src/meta')
const Sockets    = require.main.require('./src/socket.io/index')
const SioAdmin   = require.main.require('./src/socket.io/admin')
const routeHelpers = require.main.require('./src/routes/helpers')
const translator = require.main.require('./src/translator')
const user       = require.main.require('./src/user')

const HASH = 'audio-control'

let app

// Translated on the server and passed to the templates as labels, which
// works on every NodeBB 4 release: 4.14 stopped translating [[...]] tokens
// left in a rendered page, and older releases have no tx() helper.
const ACP_LABELS = ['source', 'source-help', 'title', 'title-help', 'type', 'type-file', 'type-stream', 'type-help']
const WIDGET_LABELS = ['previous', 'play', 'next', 'volume']

async function labels (keys, lang) {
	const out = {}
	await Promise.all(keys.map(async (key) => {
		const name = key.replace(/-([a-z])/g, (m, c) => c.toUpperCase())
		out[name] = await translator.translate(`[[audio-control:${key}]]`, lang)
	}))
	return out
}

exports.load = async (params) => {
	app = params.app

	const render = async (req, res) => {
		const { acpLang } = await user.getSettings(req.uid)
		res.render('admin/plugins/audio-control', {
			title: await translator.translate('[[audio-control:name]]', acpLang),
			labels: await labels(ACP_LABELS, acpLang),
		})
	}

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
		'text': '[[audio-control:name]]',
		'title': '[[audio-control:name]]',
		'iconClass': 'fa-music',
	})

	return header
}

exports.getWidgets = async (widgets) => {
	widgets.push({
		widget: 'audio-control',
		// The widgets page shows these as they are, untranslated.
		name: 'Audio Control',
		description: 'The audio player, with its track title, playlist buttons and volume.',
		content: await app.renderAsync('admin/widgets/audio-control', {
			labels: await labels(['widget-help'], meta.config.defaultLang),
		}),
	})

	return widgets
}

// The client fills the widget in: see public/js/client.js.
exports.renderWidget = async (widget) => {
	const { userLang } = await user.getSettings(widget.uid)
	widget.html = await app.renderAsync('widgets/audio-control', {
		labels: await labels(WIDGET_LABELS, userLang),
	})

	return widget
}
