# nodebb-plugin-audio-control

Adds an audio player to the navigation bar of a [NodeBB](https://github.com/NodeBB/NodeBB) forum, for a stream or an audio file.

## Requirements

NodeBB 4.0.0 or greater.

## Setup

1. Install and activate the plugin, then rebuild and restart NodeBB.
2. In the ACP, open **Plugins > Audio Control** and set the audio source: the address of a stream or an audio file. Put one address on each line to make a playlist.
3. Set the source type to **Live stream** for a broadcast, so pressing play after a pause jumps back to live.
4. Show the player in one or both of these places:
   - **Navigation:** in **Settings > Navigation**, add the **Audio Control** item (or a custom item with an ID of `navplayer` and a route of `#`). It turns into a play/pause button showing what's playing.
   - **Widget:** in **Extend > Widgets**, add the **Audio Control** widget to any area. It adds previous and next buttons for a playlist, and a volume slider.

The navbar button and the widgets control the same audio, and it keeps playing as people browse the forum.

**Note:** the source URLs are public. Every visitor, including guests, can see them in `/api/config`, even if you only show the player to some groups. Don't use a source that should be private.

The player shows the **Title** setting, or the current file name if that's blank.

## Translations

The strings are in `languages/en-GB/audio-control.json`. To add a language, copy that file to `languages/<code>/audio-control.json` (for example `languages/fr/audio-control.json`), translate the values, then rebuild and restart NodeBB.
