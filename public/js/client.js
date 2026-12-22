'use strict';

// A single audio element for the whole session, so playback keeps going when
// the user changes pages. The navbar button and any widgets all control it.
(function () {
	const audio = new Audio();
	audio.preload = 'none';

	let player = { sources: [], stream: false, title: '' };
	let index = 0;

	// True when the user pressed play. We only try to recover from errors
	// while this is set; errors while paused are ignored.
	let wanted = false;
	// Consecutive failed tracks, so we give up if nothing in the playlist works.
	let failures = 0;
	// Reconnect attempts after a live stream drops.
	let retries = 0;
	let retryTimer = null;
	// Error key to show until playback works again.
	let failed = '';

	const MAX_RETRIES = 5;
	// A stream has to play this long before its retry count starts again.
	// Otherwise one that connects and drops straight away is retried forever.
	const STEADY_MS = 30000;
	let steadyTimer = null;

	// English fallbacks, replaced once the translations load.
	const strings = {
		play: 'Play',
		pause: 'Pause',
		'error-load': 'Couldn\'t load this source',
		'error-playback': 'Playback failed',
		'error-stream-stopped': 'The stream cut out',
	};

	// iOS ignores page volume (it's always 1, set by the hardware buttons), so
	// hide the slider there.
	const canSetVolume = (function () {
		try {
			const probe = new Audio();
			probe.volume = 0.5;
			return probe.volume === 0.5;
		} catch (err) {
			return false;
		}
	}());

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
		let name = String(source).split(/[?#]/)[0].split('/').filter(Boolean).pop() || '';
		try {
			name = decodeURIComponent(name);
		} catch (err) {
			// Bad percent-encoding, so show it as-is.
		}
		return name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ') || String(source);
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

	function render() {
		const playing = !audio.paused;
		const empty = !player.sources.length;
		const broken = !playing && !!failed;
		const icon = 'fa fa-fw ' + (playing ? 'fa-pause' : (broken ? 'fa-triangle-exclamation' : 'fa-play'));
		const text = label();
		const action = (playing ? strings.pause : strings.play) + (broken ? ' (' + strings[failed] + ')' : '');

		// Themes can render the nav more than once (sidebar, mobile bar).
		navButtons().forEach(function (link) {
			const i = link.querySelector('i.fa');
			const span = link.querySelector('.nav-text');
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
			link.setAttribute('title', broken ? strings[failed] : '');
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
			prev.hidden = player.sources.length < 2;
			next.hidden = player.sources.length < 2;
			volume.hidden = !canSetVolume;
			volume.value = audio.volume;
			widget.classList.toggle('audio-control-empty', empty);
			widget.classList.toggle('audio-control-error', broken);
		});
	}

	function clearRetry() {
		clearTimeout(retryTimer);
		retryTimer = null;
	}

	function clearSteady() {
		clearTimeout(steadyTimer);
		steadyTimer = null;
	}

	function play() {
		if (!current()) {
			return;
		}
		wanted = true;
		failed = '';
		clearRetry();
		// After an error the element won't load again until its src is set, so
		// play would do nothing even once the source is back.
		if (audio.error || audio.getAttribute('src') !== current()) {
			audio.src = current();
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

	// Called when a source fails to play or a stream drops.
	function recover(reason) {
		clearSteady();
		if (!wanted || !current()) {
			return render();
		}
		if (player.stream && retries < MAX_RETRIES) {
			// About 1s, 2s, 4s, 8s, 16s. The random part spreads listeners out,
			// so they don't all reconnect at the same moment when a stream drops.
			const delay = 1000 * Math.pow(2, retries) * (0.5 + Math.random());
			retries += 1;
			clearRetry();
			retryTimer = setTimeout(function () {
				retryTimer = null;
				if (wanted) {
					audio.src = current();
					play();
				}
			}, delay);
			return render();
		}
		if (!player.stream && player.sources.length > 1 && failures < player.sources.length - 1) {
			failures += 1;
			index = (index + 1) % player.sources.length;
			audio.src = current();
			return play();
		}
		wanted = false;
		failed = reason;
		// The element still thinks it's playing after a load error.
		audio.pause();
		render();
	}

	function pause() {
		wanted = false;
		clearRetry();
		clearSteady();
		audio.pause();
		// Otherwise a paused stream resumes from its buffer, behind the live
		// broadcast. Resetting the src clears the buffer.
		if (player.stream && current()) {
			audio.src = current();
		}
		// Setting the src can drop the 'pause' event, so don't rely on it.
		render();
	}

	function toggle() {
		if (audio.paused) {
			// Someone asked for it, so allow the full number of tries again.
			failures = 0;
			retries = 0;
			play();
		} else {
			pause();
		}
	}

	function step(by) {
		const count = player.sources.length;
		if (count < 2) {
			return;
		}
		const wasPlaying = !audio.paused || !!retryTimer;
		failed = '';
		failures = 0;
		retries = 0;
		index = (index + by + count) % count;
		audio.src = current();
		if (wasPlaying) {
			play();
		}
		render();
	}

	function configure(data) {
		const playing = !audio.paused || !!retryTimer;
		const before = current();

		player = {
			sources: Array.isArray(data && data.sources) ? data.sources.map(String).filter(Boolean) : [],
			stream: !!(data && data.stream),
			title: String((data && data.title) || ''),
		};

		// Keep the current track if it's still in the new list.
		index = Math.max(0, player.sources.indexOf(before));

		if (!current()) {
			pause();
			audio.removeAttribute('src');
			failed = '';
		} else if (current() !== before) {
			failed = '';
			failures = 0;
			retries = 0;
			audio.src = current();
			if (playing) {
				play();
			}
		}
		audio.loop = player.sources.length === 1 && !player.stream;
		render();
	}

	audio.addEventListener('play', render);
	audio.addEventListener('pause', render);
	audio.addEventListener('playing', function () {
		failed = '';
		// Only count it as working once it has kept playing for a while. A
		// source that starts and then fails right away still uses up retries.
		clearSteady();
		steadyTimer = setTimeout(function () {
			steadyTimer = null;
			failures = 0;
			retries = 0;
		}, STEADY_MS);
		render();
	});
	audio.addEventListener('error', function () {
		// Resetting the src on pause can fire this with nothing loaded. Ignore it.
		if (!audio.getAttribute('src')) {
			return;
		}
		const error = audio.error;
		const reason = error && error.code === error.MEDIA_ERR_SRC_NOT_SUPPORTED ? 'error-load' : 'error-playback';
		console.warn('[audio-control] ' + strings[reason] + ': ' + current(), error);
		recover(reason);
	});
	audio.addEventListener('ended', function () {
		if (player.stream) {
			// Live streams don't end on their own, so it dropped.
			return recover('error-stream-stopped');
		}
		// The track played to the end, so it worked.
		clearSteady();
		failures = 0;
		if (player.sources.length > 1) {
			index = (index + 1) % player.sources.length;
			play();
		}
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
		configure(config.audioControl);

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
		socket.on('audioUpdate', configure);
	});

	// Widgets and the nav get re-rendered on these, so update them.
	$(window).on('action:ajaxify.end action:widgets.loaded', render);
}());
