'use strict';

// One audio element for the whole session, so the sound carries on while the
// reader moves between pages. The navigation item and any Audio Control
// widgets are views of it.
(function () {
	const audio = new Audio();
	audio.preload = 'none';

	let player = { sources: [], stream: false, title: '' };
	let index = 0;

	// Whether the reader asked for sound, so that an error while playing can
	// be recovered from, and an error while paused is left alone.
	let wanted = false;
	// Tracks that failed in a row, so a playlist where nothing plays stops.
	let failures = 0;
	// Reconnection attempts for a live stream that dropped.
	let retries = 0;
	let retryTimer = null;
	// Why the player stopped, shown until it plays again.
	let failed = '';

	const MAX_RETRIES = 5;

	// English until the forum's translations arrive.
	const strings = {
		play: 'Play',
		pause: 'Pause',
		'error-load': 'This source could not be loaded',
		'error-playback': 'Playback failed',
		'error-stream-stopped': 'The stream stopped',
	};

	// iOS and iPadOS ignore a page's volume and always report 1: the hardware
	// buttons set it. Hide the slider there, since it would do nothing.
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
		// Storage is not available; keep the default volume.
	}

	const current = () => player.sources[index] || '';

	// "https://example.org/music/My%20Song.mp3" -> "My Song"
	function trackName(source) {
		let name = String(source).split(/[?#]/)[0].split('/').filter(Boolean).pop() || '';
		try {
			name = decodeURIComponent(name);
		} catch (err) {
			// Not valid percent-encoding; show it as it is.
		}
		return name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ') || String(source);
	}

	function label() {
		if (!player.sources.length) {
			return '';
		}
		// A title of its own names the whole player; in a playlist the track is worth showing too.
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

		// The theme can render the navigation more than once (sidebar, mobile bar).
		document.querySelectorAll('[id="navplayer"]').forEach(function (link) {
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

		document.querySelectorAll('.audio-control-widget').forEach(function (widget) {
			const toggle = widget.querySelector('.audio-control-toggle');
			toggle.querySelector('i').className = icon;
			toggle.setAttribute('aria-label', action);
			toggle.setAttribute('title', broken ? strings[failed] : '');
			toggle.disabled = empty;
			widget.querySelector('.audio-control-title').textContent = text;
			widget.querySelector('.audio-control-prev').hidden = player.sources.length < 2;
			widget.querySelector('.audio-control-next').hidden = player.sources.length < 2;
			const volume = widget.querySelector('.audio-control-volume');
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

	function play() {
		if (!current()) {
			return;
		}
		wanted = true;
		failed = '';
		clearRetry();
		if (audio.getAttribute('src') !== current()) {
			audio.src = current();
		}
		// A single file repeats; a playlist moves on when a track ends. A live
		// stream never loops: when it ends it is reconnected instead.
		audio.loop = player.sources.length === 1 && !player.stream;
		audio.play().catch(function (err) {
			if (err && err.name === 'NotAllowedError') {
				// The browser wants a click first. Nothing is wrong with the source.
				wanted = false;
			}
			// Other failures also raise an "error" event, handled below; an
			// AbortError only means the source changed before it started.
			render();
		});
	}

	// The source could not be played, or a stream dropped.
	function recover(reason) {
		if (!wanted || !current()) {
			return render();
		}
		if (player.stream && retries < MAX_RETRIES) {
			// 1s, 2s, 4s, 8s, 16s.
			const delay = 1000 * Math.pow(2, retries);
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
		// After a load error the element still reports that it is playing.
		audio.pause();
		render();
	}

	function pause() {
		wanted = false;
		clearRetry();
		audio.pause();
		// A paused live stream keeps what it has buffered and would resume from
		// there, behind the broadcast. Setting the source again drops it.
		if (player.stream && current()) {
			audio.src = current();
		}
	}

	function toggle() {
		if (audio.paused) {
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

		// Stay on the track that is playing if the new list still has it.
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
		failures = 0;
		retries = 0;
		failed = '';
		render();
	});
	audio.addEventListener('error', function () {
		// Setting the source again after pausing a stream can leave none to load.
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
			// A live stream does not end on its own: it dropped.
			return recover('error-stream-stopped');
		}
		if (player.sources.length > 1) {
			index = (index + 1) % player.sources.length;
			play();
		}
		render();
	});

	// Listen in the capture phase: ajaxify handles links on document.body, so a
	// handler that waits for the click to bubble runs too late to stop it. On a
	// forum in a subfolder the item's link is "/forum#", which ajaxify would
	// follow to the home page.
	document.addEventListener('click', function (event) {
		const link = event.target.closest && event.target.closest('[id="navplayer"]');
		if (!link) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		toggle();
	}, true);
	$(document).on('click', '.audio-control-toggle', toggle);
	$(document).on('click', '.audio-control-next', function () { step(1); });
	$(document).on('click', '.audio-control-prev', function () { step(-1); });
	$(document).on('input', '.audio-control-volume', function () {
		audio.volume = parseFloat(this.value);
		try {
			window.localStorage.setItem('audio-control:volume', String(audio.volume));
		} catch (err) {
			// Storage is not available; the volume lasts for this page only.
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
				// Keep the English strings.
			});
		});

		// An admin saved the settings.
		socket.on('audioUpdate', configure);
	});

	// Widgets and the navigation are drawn again on these.
	$(window).on('action:ajaxify.end action:widgets.loaded', render);
}());
