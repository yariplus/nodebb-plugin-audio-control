# nodebb-plugin-audio-control

Adds an audio player to the navigation bar of a [NodeBB](https://github.com/NodeBB/NodeBB) forum, for a stream or an audio file.

## Requirements

NodeBB 4.0.0 or greater.

## Setup

1. Install and activate the plugin, then rebuild and restart NodeBB.
2. In the ACP, open **Plugins > Audio Control** and set the audio source.
3. In **Settings > Navigation**, add a custom item with an ID of `navplayer` and a route of `#`. The player is shown in place of that item.
