<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0">
			<form role="form" id="audio-control">
				<div class="mb-3">
					<label class="form-label" for="source">Audio Source</label>
					<input class="form-control" type="text" id="source" data-key="source">
					<p class="form-text">Saving sets the source and updates connected clients.</p>
				</div>
				<div class="mb-3">
					<label class="form-label" for="type">Source Type</label>
					<select class="form-select" id="type" data-key="type">
						<option value="file">Audio file</option>
						<option value="stream">Live stream</option>
					</select>
					<p class="form-text">For a live stream, pausing drops what the browser has buffered, so the player picks the stream up live when it is resumed and not where it was paused.</p>
				</div>
			</form>
		</div>
	</div>
</div>
