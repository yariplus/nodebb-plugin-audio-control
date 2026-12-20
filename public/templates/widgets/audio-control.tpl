<audio-control-widget class="audio-control-widget d-flex align-items-center gap-2">
	<button type="button" class="btn btn-sm btn-light border audio-control-prev" aria-label="{labels.previous}" hidden><i class="fa fa-fw fa-backward-step"></i></button>
	<button type="button" class="btn btn-sm btn-primary audio-control-toggle" aria-label="{labels.play}"><i class="fa fa-fw fa-play"></i></button>
	<button type="button" class="btn btn-sm btn-light border audio-control-next" aria-label="{labels.next}" hidden><i class="fa fa-fw fa-forward-step"></i></button>
	<span class="audio-control-title flex-grow-1 text-truncate small fw-semibold"></span>
	<input type="range" class="form-range audio-control-volume" min="0" max="1" step="0.05" value="1" aria-label="{labels.volume}">
</audio-control-widget>
