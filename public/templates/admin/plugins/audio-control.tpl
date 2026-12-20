<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0">
			<form role="form" id="audio-control">
				<div class="mb-3">
					<label class="form-label" for="source">{labels.source}</label>
					<textarea class="form-control" id="source" name="source" rows="4"></textarea>
					<p class="form-text">{labels.sourceHelp}</p>
				</div>
				<div class="mb-3">
					<label class="form-label" for="title">{labels.title}</label>
					<input class="form-control" type="text" id="title" name="title">
					<p class="form-text">{labels.titleHelp}</p>
				</div>
				<div class="mb-3">
					<label class="form-label" for="type">{labels.type}</label>
					<select class="form-select" id="type" name="type">
						<option value="file">{labels.typeFile}</option>
						<option value="stream">{labels.typeStream}</option>
					</select>
					<p class="form-text">{labels.typeHelp}</p>
				</div>
			</form>
		</div>
	</div>
</div>
