$(document).ready(function () {
	var $navplayer = $('#navplayer'), $audio, ajs;
	var player = config.audioControl || {};

	if (!$navplayer.length) {
		return;
	}

	function load(source) {
		ajs[0].load(source);
	}

	// audio.js is a plain global script that finds its images relative to its own
	// <script> tag, so it is loaded from the static dir rather than bundled.
	var script = document.createElement('script');
	script.src = config.relative_path + '/assets/plugins/nodebb-plugin-audio-control/public/vendor/audio.min.js';
	script.onload = function () {
		// An admin saved the settings.
		socket.on('audioUpdate', function (data) {
			player = data || {};
			if (!ajs) {
				return;
			}

			var playing = !ajs[0].element.paused;
			load(player.source);
			if (playing) {
				ajs[0].play();
			}
		});

		$audio = $('<audio preload="none"/>');
		$audio.appendTo($navplayer);
		audiojs.events.ready(function () {
			ajs = audiojs.createAll({ preload: false, loop: true });
			load(player.source);

			// A paused live stream keeps what it has buffered and would resume
			// from there, behind the broadcast. Loading the source again drops it.
			ajs[0].element.addEventListener('pause', function () {
				if (player.stream && !ajs[0].element.ended) {
					load(player.source);
				}
			});
		});
	};
	document.head.appendChild(script);
});
