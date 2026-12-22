'use strict';

define('admin/plugins/audio-control', ['settings'], function (settings) {
	var ACP = {};

	ACP.init = function () {
		var form = $('#audio-control');

		var save = $('#save');

		// Saving a form that hasn't loaded would clear the stored settings, and
		// loading replaces anything typed before it, so keep both off until then.
		var loaded = false;
		save.prop('disabled', true);
		form.prop('inert', true);

		function load() {
			settings.load('audio-control', form, function (err) {
				if (err) {
					return require(['alerts'], function (alerts) {
						alerts.error(err);
					});
				}
				loaded = true;
				save.prop('disabled', false);
				form.prop('inert', false);
			});
		}
		load();

		// If the connection drops before the answer arrives, it never will.
		$(window).off('action:reconnected.audio-control').on('action:reconnected.audio-control', function () {
			if (!loaded) {
				load();
			}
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
