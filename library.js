// nodebb-plugin-audio-control

const db         = require.main.require('./src/database')
const meta       = require.main.require('./src/meta')
const Sockets    = require.main.require('./src/socket.io/index')
const SocketPlugins = require.main.require('./src/socket.io/plugins')
const routeHelpers = require.main.require('./src/routes/helpers')
const translator = require.main.require('./src/translator')
const user       = require.main.require('./src/user')

const HASH = 'audio-control'

let app

// Translate labels on the server and pass them to the templates. 4.15 stopped
// translating [[...]] tokens in rendered pages, and older versions don't have
// the tx() helper, so this works across all of NodeBB 4.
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

	SocketPlugins.audioControl = {
		getConfig: playerConfig,
	}

	await migrateSettings()
}

// Send new settings to everyone with the forum open, guests too. This runs on
// every save of our settings, whoever saves them, so admins with only the
// settings privilege get the live update as well.
exports.settingsSet = async ({ plugin }) => {
	if (plugin !== HASH || !Sockets.server) {
		return
	}

	Sockets.server.emit('audioUpdate', await playerConfig())
}

// Versions up to 0.2.0 stored settings as JSON in a "_" field, using settings
// helpers that NodeBB 4.17 removed. Convert them to plain fields, which is what
// settings.load() and settings.save() use now.
async function migrateSettings () {
	const stored = await meta.settings.get(HASH)
	if (typeof stored._ !== 'string') {
		return
	}

	let old = {}
	try {
		old = JSON.parse(stored._) || {}
	} catch (err) {
		// Couldn't parse it, so use the defaults.
	}

	// Write the new fields before removing the old ones, so stopping partway
	// can't lose the settings. The last argument is "quiet": without it the
	// dashboard asks for a restart that isn't needed.
	await meta.settings.set(HASH, {
		source: String(old.source || ''),
		type: old.type === 'stream' ? 'stream' : 'file',
		title: String(old.title || ''),
	}, true)
	await db.deleteObjectFields(`settings:${HASH}`, ['_', 'v'])
}

// One source URL per line; more than one makes a playlist. meta.settings is
// cached and the cache is cleared on save, so reading it every time is fine.
async function playerConfig () {
	const settings = await meta.settings.get(HASH)

	return {
		sources: String(settings.source || '').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean),
		stream: settings.type === 'stream',
		title: String(settings.title || '').trim(),
	}
}

// The player gets its sources from the page config, so it works before the
// socket connects. NodeBB before 4.14 translates the finished page, config
// included, so a title like "[[global:home]]" would be translated there, and a
// quote in the result breaks every page. client.js undoes the escaping.
exports.configGet = async (config) => {
	const { sources, stream, title } = await playerConfig()
	config.audioControl = {
		sources: sources.map(source => translator.escape(source)),
		stream,
		title: translator.escape(title),
	}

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
	const { widgetHelp } = await labels(['widget-help'], meta.config.defaultLang)

	widgets.push({
		widget: 'audio-control',
		// The widgets page doesn't translate these.
		name: 'Audio Control',
		description: 'Audio player with track title, playlist controls and volume.',
		// Not a template: until NodeBB is rebuilt after an update, a new one is
		// missing, and that breaks the widgets page for every plugin.
		content: `<p class="form-text">${widgetHelp}</p>`,
	})

	return widgets
}

// client.js fills in the widget.
exports.renderWidget = async (widget) => {
	// The page's language: guests can get theirs from the browser.
	const { userLang } = widget.templateData.config
	widget.html = await app.renderAsync('widgets/audio-control', {
		labels: await labels(WIDGET_LABELS, userLang || meta.config.defaultLang),
	})

	return widget
}
