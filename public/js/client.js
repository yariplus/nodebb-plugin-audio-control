'use strict';

// A single audio element for the whole session, so playback keeps going when
// the user changes pages. The navbar button and any widgets all control it.
(function () {
	const audio = new Audio();
	audio.preload = 'none';

	let player = { sources: [], stream: false, title: '' };
	let index = 0;

	// True from when the user presses play until they pause or we give up. The
	// buttons show this rather than audio.paused, which is also true while we
	// wait to reconnect. Errors are ignored while it's false.
	let wanted = false;
	// Set when a live stream was paused by something other than our buttons. What
	// it has buffered is out of date, so it needs loading again before it plays.
	let stale = false;
	// Consecutive failed tracks, so we give up if nothing in the playlist works.
	let failures = 0;
	// Which way to go past a failed track: -1 after "previous".
	let direction = 1;
	// Reconnect attempts after a live stream drops.
	let retries = 0;
	let retryTimer = null;
	// Where a file was when its connection dropped: { source, time }. Kept while
	// the rest of the playlist is tried, in case that doesn't work either.
	let resume = null;
	// Error key to show until playback works again.
	let failed = '';
	// How many times the settings were sent to this page.
	let updates = 0;

	const MAX_RETRIES = 5;
	// A stream has to play this long before its retry count starts again.
	// Otherwise one that connects and drops straight away is retried forever.
	const STEADY_MS = 30000;
	let steadyTimer = null;
	// How long a stream can go without sending anything before we reconnect. The
	// browser would wait forever if the connection stays open.
	const STALL_MS = 15000;
	let stallTimer = null;

	// English fallbacks, replaced once the translations load.
	const strings = {
		play: 'Play',
		pause: 'Pause',
		'error-load': 'Couldn\'t load this source',
		'error-playback': 'Playback failed',
		'error-stream-stopped': 'The stream cut out',
	};

	// iPhones ignore page volume (it's always 1, set by the hardware buttons), so
	// hide the slider there. They accept a new value at first and put the old one
	// back a moment later, so check after that.
	let canSetVolume = true;
	const probe = new Audio();
	probe.volume = 0.5;
	setTimeout(function () {
		canSetVolume = probe.volume === 0.5;
		render();
	}, 100);

	try {
		const volume = parseFloat(window.localStorage.getItem('audio-control:volume'));
		if (volume >= 0 && volume <= 1) {
			audio.volume = volume;
		}
	} catch (err) {
		// No localStorage, so use the default volume.
	}

	const current = () => player.sources[index] || '';

	// Page content can carry any id or class: posts when HTML is allowed,
	// descriptions of remote categories, chats. So not everything that matches
	// is the player. The navigation is drawn outside #content (the part ajaxify
	// replaces), and the other places other people's content shows up are below.
	const NOT_NAV = '#content, .chat-modal, [component="chat/message/body"], [component="post/content"], .composer, .modal';

	function isNavButton(el) {
		return !el.closest(NOT_NAV);
	}

	function navButtons() {
		return Array.prototype.filter.call(document.querySelectorAll('[id="navplayer"]'), isNavButton);
	}

	// The widget's root is an <audio-control-widget> element. Post sanitizing
	// removes tags it doesn't know, so content can't fake one.
	function widgets() {
		return document.querySelectorAll('audio-control-widget');
	}

	// "https://example.org/music/My%20Song.mp3" -> "My Song"
	function trackName(source) {
		// Split off "https://user:password@example.org", if it has that part.
		const [, host, path] = String(source).split(/[?#]/)[0].match(/^(?:(?:[a-z][a-z0-9+.-]*:)?\/\/(?:[^/@]*@)?([^/]*))?([^]*)$/i);
		let name = path.split('/').filter(Boolean).pop() || '';
		try {
			name = decodeURIComponent(name);
		} catch (err) {
			// Bad percent-encoding, so show it as-is.
		}
		name = name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ');
		// Streams are often just a host and port, or that and "/;".
		return name.replace(/^;/, '') || host || String(source);
	}

	function label() {
		if (!player.sources.length) {
			return '';
		}
		// With a custom title, also show the track name when there's a playlist.
		if (player.title && player.sources.length > 1) {
			return player.title + ': ' + trackName(current());
		}
		return player.title || trackName(current());
	}

	// Harmony marks the text of a link with .nav-text. Persona and Peace have it
	// in a plain <span>, next to a badge with a component attribute, and don't
	// handle long names, so mark it for our stylesheet.
	function navText(link) {
		const text = link.querySelector('.nav-text');
		if (text) {
			return text;
		}
		const span = Array.from(link.children).find(function (el) {
			return el.matches('span:not([component])') && !el.childElementCount;
		});
		if (span) {
			span.classList.add('audio-control-nav-text');
		}
		return span;
	}

	// Themes put the tooltip on the <li>, if the item has one. Bootstrap keeps the
	// text in its own attribute once it has set a tooltip up. This is the only
	// place Harmony shows the text while its sidebar is closed.
	function setTooltip(link, text) {
		const BS_TITLE = 'data-bs-original-title';
		const item = link.closest('li');
		const el = item && (item.getAttribute('title') || item.getAttribute(BS_TITLE)) ? item : link;
		const attribute = el.hasAttribute(BS_TITLE) ? BS_TITLE : 'title';
		if (el.dataset.audioControlTitle === undefined) {
			el.dataset.audioControlTitle = el.getAttribute(attribute) || '';
		}
		el.setAttribute(attribute, text || el.dataset.audioControlTitle);
	}

	function render() {
		const playing = wanted;
		const empty = !player.sources.length;
		const broken = !playing && !!failed;
		const icon = 'fa fa-fw ' + (playing ? 'fa-pause' : (broken ? 'fa-triangle-exclamation' : 'fa-play'));
		const text = label();
		const action = (playing ? strings.pause : strings.play) + (broken ? ' (' + strings[failed] + ')' : '');

		// Themes can render the nav more than once (sidebar, mobile bar).
		navButtons().forEach(function (link) {
			const i = link.querySelector('i.fa');
			const span = navText(link);
			if (span && !link.dataset.audioControlText) {
				link.dataset.audioControlText = span.textContent;
			}
			if (i) {
				i.className = icon;
			}
			if (span) {
				span.textContent = text || link.dataset.audioControlText || '';
			}
			link.setAttribute('aria-label', text ? action + ': ' + text : action);
			setTooltip(link, broken ? text + ' (' + strings[failed] + ')' : text);
			// In a subfolder the link is "/forum#", which core takes for a link to
			// the current page and highlights everywhere.
			link.setAttribute('href', '#');
			link.classList.remove('active');
			link.classList.toggle('audio-control-empty', empty);
			link.classList.toggle('audio-control-error', broken);
		});

		widgets().forEach(function (widget) {
			const toggle = widget.querySelector('.audio-control-toggle');
			const title = widget.querySelector('.audio-control-title');
			const prev = widget.querySelector('.audio-control-prev');
			const next = widget.querySelector('.audio-control-next');
			const volume = widget.querySelector('.audio-control-volume');
			// Skip it if a theme or plugin changed the markup, rather than throw
			// and leave every other player on the page out of date.
			if (!toggle || !title || !prev || !next || !volume) {
				return;
			}
			const i = toggle.querySelector('i');
			if (i) {
				i.className = icon;
			}
			toggle.setAttribute('aria-label', action);
			toggle.setAttribute('title', broken ? strings[failed] : '');
			toggle.disabled = empty;
			title.textContent = text;
			title.setAttribute('title', text);
			prev.hidden = player.sources.length < 2;
			next.hidden = player.sources.length < 2;
			volume.hidden = !canSetVolume;
			volume.value = audio.volume;
			widget.classList.toggle('audio-control-empty', empty);
			widget.classList.toggle('audio-control-error', broken);
		});
	}

	function clearTimers() {
		clearTimeout(retryTimer);
		clearTimeout(steadyTimer);
		clearTimeout(stallTimer);
		stallTimer = null;
	}

	function load() {
		stale = false;
		audio.src = current();
		// Always set the position. One that was set for a source that never loaded
		// is kept for the next.
		audio.currentTime = !player.stream && resume && resume.source === current() ? resume.time : 0;
	}

	function play() {
		if (!current()) {
			return;
		}
		wanted = true;
		failed = '';
		clearTimers();
		// After an error the element won't load again until its src is set, so
		// play would do nothing even once the source is back.
		if (stale || audio.error || audio.getAttribute('src') !== current()) {
			load();
		}
		// Loop a single file. Playlists advance on 'ended', and live streams
		// reconnect instead of looping.
		audio.loop = player.sources.length === 1 && !player.stream;
		audio.play().catch(function (err) {
			if (err && err.name === 'NotAllowedError') {
				// Autoplay blocked until the user clicks. Not a source problem.
				wanted = false;
			}
			// Real failures fire the 'error' event too, which is handled below.
			// AbortError just means the source changed before playback began.
			render();
		});
	}

	function stop() {
		wanted = false;
		clearTimers();
		audio.pause();
		// Otherwise a paused stream resumes from its buffer, behind the live
		// broadcast. Resetting the src clears the buffer.
		if (player.stream && current()) {
			load();
		}
		// Setting the src can drop the 'pause' event, so don't rely on it.
		render();
	}

	// Called when a source fails to play or a stream drops.
	function recover(reason) {
		clearTimers();
		if (!wanted || !current()) {
			return render();
		}
		if (player.stream && retries < MAX_RETRIES) {
			// About 1s, 2s, 4s, 8s, 16s. The random part spreads listeners out,
			// so they don't all reconnect at the same moment when a stream drops.
			const delay = 1000 * Math.pow(2, retries) * (0.5 + Math.random());
			retries += 1;
			retryTimer = setTimeout(function () {
				load();
				play();
			}, delay);
			return render();
		}
		if (!player.stream && player.sources.length > 1) {
			index = (index + direction + player.sources.length) % player.sources.length;
			if (failures < player.sources.length - 1) {
				failures += 1;
				return play();
			}
			// All of them failed, so we're back at the one that failed first.
		}
		failed = reason;
		stop();
	}

	function toggle() {
		if (wanted) {
			return stop();
		}
		// Someone asked for it, so allow the full number of tries again.
		failures = 0;
		retries = 0;
		direction = 1;
		play();
		render();
	}

	// Load the current track after it changed, and play it if we were playing.
	function change(by) {
		direction = by;
		resume = null;
		failed = '';
		failures = 0;
		retries = 0;
		load();
		if (wanted) {
			play();
		}
	}

	function step(by) {
		const count = player.sources.length;
		if (count < 2) {
			return;
		}
		index = (index + by + count) % count;
		change(by);
		render();
	}

	function configure(data) {
		const before = current();
		const wasStream = player.stream;

		player = {
			sources: Array.isArray(data && data.sources) ? data.sources.map(String).filter(Boolean) : [],
			stream: !!(data && data.stream),
			title: String((data && data.title) || ''),
		};

		// Keep the current track if it's still in the new list. The same one can
		// be in there more than once, so look where it was first.
		if (current() !== before) {
			index = Math.max(0, player.sources.indexOf(before));
		}

		if (!current()) {
			failed = '';
			stop();
			// Without load() the old source stays connected.
			audio.removeAttribute('src');
			audio.load();
		} else if (current() !== before || (player.stream !== wasStream && !wanted)) {
			change(1);
		}
		audio.loop = player.sources.length === 1 && !player.stream;
		render();
	}

	audio.addEventListener('play', function () {
		// Started by a media key, for example, rather than our buttons.
		if (!wanted && !audio.paused) {
			toggle();
		}
		render();
	});
	audio.addEventListener('pause', function () {
		// Paused by a media key, a phone call or the browser: stop() clears
		// "wanted" before it pauses. Reaching the end of a track also fires this.
		if (wanted && audio.paused && !audio.ended) {
			wanted = false;
			// Don't reset the src here, or the media key can't start it again.
			stale = player.stream;
			clearTimers();
		}
		render();
	});
	audio.addEventListener('playing', function () {
		failed = '';
		// Only count it as working once it has kept playing for a while. A
		// source that starts and then fails right away still uses up retries.
		clearTimers();
		steadyTimer = setTimeout(function () {
			failures = 0;
			retries = 0;
			resume = null;
		}, STEADY_MS);
		render();
	});
	function watchForStall() {
		clearTimeout(stallTimer);
		stallTimer = setTimeout(function () {
			if (player.stream) {
				recover('error-stream-stopped');
			}
		}, STALL_MS);
	}
	audio.addEventListener('waiting', function () {
		if (wanted && player.stream) {
			watchForStall();
		}
	});
	audio.addEventListener('progress', function () {
		// It's slow, but it's still sending.
		if (stallTimer) {
			watchForStall();
		}
	});
	audio.addEventListener('error', function () {
		// Resetting the src on pause can fire this with nothing loaded. Ignore it.
		if (!audio.getAttribute('src')) {
			return;
		}
		const error = audio.error;
		if (!failures && audio.currentTime) {
			// Not if the file itself is broken there: it would only fail again.
			resume = error && error.code === error.MEDIA_ERR_DECODE ? null : { source: current(), time: audio.currentTime };
		}
		const reason = error && error.code === error.MEDIA_ERR_SRC_NOT_SUPPORTED ? 'error-load' : 'error-playback';
		console.warn('[audio-control] ' + strings[reason] + ': ' + current(), error);
		recover(reason);
	});
	audio.addEventListener('ended', function () {
		wanted = true;
		if (player.stream) {
			// Live streams don't end on their own, so it dropped.
			return recover('error-stream-stopped');
		}
		// The track played to the end, so it worked.
		failures = 0;
		direction = 1;
		resume = null;
		index = (index + 1) % player.sources.length;
		play();
		render();
	});

	// Use the capture phase. ajaxify listens on document.body, so a bubbling
	// handler would be too late to stop it. On a forum in a subfolder the link
	// is "/forum#", and ajaxify would navigate to the home page.
	document.addEventListener('click', function (event) {
		const link = event.target.closest && event.target.closest('[id="navplayer"]');
		if (!link || !isNavButton(link)) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		toggle();
	}, true);
	$(document).on('click', 'audio-control-widget .audio-control-toggle', toggle);
	$(document).on('click', 'audio-control-widget .audio-control-next', function () { step(1); });
	$(document).on('click', 'audio-control-widget .audio-control-prev', function () { step(-1); });
	$(document).on('input', 'audio-control-widget .audio-control-volume', function () {
		const volume = parseFloat(this.value);
		if (!(volume >= 0 && volume <= 1)) {
			return;
		}
		audio.volume = volume;
		try {
			window.localStorage.setItem('audio-control:volume', String(audio.volume));
		} catch (err) {
			// No localStorage, so the volume won't be remembered.
		}
		render();
	});

	$(document).ready(function () {
		configure(unescapeKeys(config.audioControl));

		require(['translator'], function (translator) {
			const keys = Object.keys(strings);
			Promise.all(keys.map(function (key) {
				return translator.translate('[[audio-control:' + key + ']]');
			})).then(function (texts) {
				keys.forEach(function (key, i) {
					strings[key] = texts[i];
				});
				render();
			}).catch(function () {
				// Keep the English fallbacks.
			});
		});

		// Sent when an admin saves the settings.
		socket.on('audioUpdate', function (data) {
			updates += 1;
			configure(data);
		});

		// Settings saved while this page was loading or disconnected never
		// reached it, so ask for them whenever it connects.
		socket.on('connect', askForSettings);
		if (socket.connected) {
			askForSettings();
		}
	});

	// The server escapes [[ and ]] in the page's config, see library.js.
	function unescapeKeys(data) {
		return JSON.parse(JSON.stringify(data || {}).replace(/&lsqb;/g, '[').replace(/&rsqb;/g, ']'));
	}

	function askForSettings() {
		const before = updates;
		socket.emit('plugins.audioControl.getConfig', {}, function (err, data) {
			// Anything sent in the meantime is newer than this.
			if (!err && before === updates) {
				configure(data);
			}
		});
	}

	// Widgets and the nav get re-rendered on these, so update them.
	$(window).on('action:ajaxify.end action:widgets.loaded', render);
}());
