'use strict';

define('admin/plugins/audio-control', ['settings'], function (settings) {
	var ACP = {};

	ACP.init = function () {
		settings.sync('audio-control', $('#audio-control'));

		$('#save').on('click', function () {
			settings.persist('audio-control', $('#audio-control'), function () {
				socket.emit('admin.settings.syncAudioControl');
			});
		});
	};

	return ACP;
});
