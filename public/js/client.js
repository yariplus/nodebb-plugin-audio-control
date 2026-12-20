'use strict';

// One audio element for the whole session, so the sound carries on while the
// reader moves between pages. The navigation item and any Audio Control
// widgets are views of it.
(function () {
	const audio = new Audio();
	audio.preload = 'none';

	let player = { sources: [], stream: false, title: '' };
	let index = 0;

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
		const icon = 'fa fa-fw ' + (playing ? 'fa-pause' : 'fa-play');
		const text = label();
		const action = playing ? 'Pause' : 'Play';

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
			link.classList.toggle('audio-control-empty', empty);
		});

		document.querySelectorAll('.audio-control-widget').forEach(function (widget) {
			const toggle = widget.querySelector('.audio-control-toggle');
			toggle.querySelector('i').className = icon;
			toggle.setAttribute('aria-label', action);
			toggle.disabled = empty;
			widget.querySelector('.audio-control-title').textContent = text;
			widget.querySelector('.audio-control-prev').hidden = player.sources.length < 2;
			widget.querySelector('.audio-control-next').hidden = player.sources.length < 2;
			widget.querySelector('.audio-control-volume').value = audio.volume;
			widget.classList.toggle('audio-control-empty', empty);
		});
	}

	function play() {
		if (!current()) {
			return;
		}
		if (audio.getAttribute('src') !== current()) {
			audio.src = current();
		}
		// A single source repeats; a playlist moves on when a track ends.
		audio.loop = player.sources.length === 1;
		audio.play().catch(render);
	}

	function pause() {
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
		const wasPlaying = !audio.paused;
		index = (index + by + count) % count;
		audio.src = current();
		if (wasPlaying) {
			play();
		}
		render();
	}

	function configure(data) {
		const playing = !audio.paused;
		const before = current();

		player = {
			sources: Array.isArray(data && data.sources) ? data.sources.map(String).filter(Boolean) : [],
			stream: !!(data && data.stream),
			title: String((data && data.title) || ''),
		};

		// Stay on the track that is playing if the new list still has it.
		index = Math.max(0, player.sources.indexOf(before));

		if (!current()) {
			audio.pause();
			audio.removeAttribute('src');
		} else if (current() !== before) {
			audio.src = current();
			if (playing) {
				play();
			}
		}
		audio.loop = player.sources.length === 1;
		render();
	}

	audio.addEventListener('play', render);
	audio.addEventListener('pause', render);
	audio.addEventListener('error', render);
	audio.addEventListener('ended', function () {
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

		// An admin saved the settings.
		socket.on('audioUpdate', configure);
	});

	// Widgets and the navigation are drawn again on these.
	$(window).on('action:ajaxify.end action:widgets.loaded', render);
}());
