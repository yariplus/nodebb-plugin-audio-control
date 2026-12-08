$(document).ready(function () {
	var $navplayer = $('#navplayer'), $audio, ajs;
	if ($navplayer.length) {
		// audio.js is a plain global script that finds its images relative to its own
		// <script> tag, so it is loaded from the static dir rather than bundled.
		var script = document.createElement('script');
		script.src = config.relative_path + '/assets/plugins/nodebb-plugin-audio-control/public/vendor/audio.min.js';
		script.onload = function () {
			socket.on('audioUpdate', function (data) {
				if (ajs) {
					if (!ajs[0].element.paused) {
						ajs[0].load(data.source);
						ajs[0].play();
					}else{
						ajs[0].load(data.source);
					}
				}
			});

			socket.on('audioInit', function (data) {
				if (!$navplayer.find('audio').length) {
					$audio = $('<audio preload="none"/>');
					$audio.appendTo($navplayer);
					audiojs.events.ready(function () {
						ajs = audiojs.createAll({preload: false, loop: true, init: function() { var player = this.settings.createPlayer; }});
						ajs[0].load(data.source);
					});
				}
			});

			socket.emit('plugins.AudioControl.initPlayer');
		};
		document.head.appendChild(script);
	}
});
