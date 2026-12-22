'use strict';

define('admin/plugins/audio-control', ['settings'], function (settings) {
	var ACP = {};

	ACP.init = function () {
		var form = $('#audio-control');

		var save = $('#save');

		// Saving a form that hasn't loaded would clear the stored settings, so
		// keep the button off until it has.
		save.prop('disabled', true);
		settings.load('audio-control', form, function (err) {
			if (err) {
				return require(['alerts'], function (alerts) {
					alerts.error(err);
				});
			}
			save.prop('disabled', false);
		});

		// Enter in the title field submits the form, which would reload the page
		// and lose the changes. Save instead.
		form.on('submit', function (event) {
			event.preventDefault();
			save.get(0).click();
		});

		save.on('click', function () {
			settings.save('audio-control', form, function (err) {
				if (err) {
					return require(['alerts'], function (alerts) {
						alerts.error(err);
					});
				}
				require(['alerts'], function (alerts) {
					alerts.success('[[admin/admin:changes-saved-message]]');
				});
			});
		});
	};

	return ACP;
});
