'use strict';

define('admin/plugins/audio-control', ['settings'], function (settings) {
	var ACP = {};

	ACP.init = function () {
		var form = $('#audio-control');

		settings.load('audio-control', form);

		$('#save').on('click', function () {
			settings.save('audio-control', form, function (err) {
				if (err) {
					return require(['alerts'], function (alerts) {
						alerts.error(err);
					});
				}
				// Send the new settings to everyone connected.
				socket.emit('admin.settings.syncAudioControl');
				require(['alerts'], function (alerts) {
					alerts.success('[[admin/admin:changes-saved-message]]');
				});
			});
		});
	};

	return ACP;
});
