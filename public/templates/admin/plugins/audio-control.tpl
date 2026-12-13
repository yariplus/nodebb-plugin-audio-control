<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0">
			<form role="form" id="audio-control">
				<div class="mb-3">
					<label class="form-label" for="source">Audio Source</label>
					<textarea class="form-control" id="source" data-key="source" rows="4"></textarea>
					<p class="form-text">The address of a stream or an audio file. Put one address on each line to make a playlist; it plays in order and starts over at the end. Saving updates connected clients.</p>
				</div>
				<div class="mb-3">
					<label class="form-label" for="title">Title</label>
					<input class="form-control" type="text" id="title" data-key="title">
					<p class="form-text">Shown beside the play button. Leave empty to show the name of the file that is playing.</p>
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
