# nodebb-plugin-audio-control

Adds an audio player to the navigation bar of a [NodeBB](https://github.com/NodeBB/NodeBB) forum, for a stream or an audio file.

## Requirements

NodeBB 4.0.0 or greater.

## Setup

1. Install and activate the plugin, then rebuild and restart NodeBB.
2. In the ACP, open **Plugins > Audio Control** and set the audio source: the address of a stream or an audio file. Put one address on each line to make a playlist.
3. Set the source type to **Live stream** for a broadcast, so that resuming after a pause picks the stream up live.
4. Show the player in one or both of these places:
   - **Navigation:** in **Settings > Navigation**, add the **Audio Control** item (or a custom item with an ID of `navplayer` and a route of `#`). It becomes a play/pause button that shows the title of what is playing.
   - **Widget:** in **Extend > Widgets**, add the **Audio Control** widget to any area. It adds previous and next buttons for a playlist, and a volume slider.

The navigation item and the widgets control the same audio, and it keeps playing while the reader moves between pages.

The audio sources are public: every visitor, guests included, is sent their addresses with the forum's settings (in `/api/config`), whoever the navigation item or widget is shown to. Don't use a source that only some members should hear.

The title shown is the **Title** setting, or the name of the file that is playing when that is empty.

## Translations

The strings are in `languages/en-GB/audio-control.json`. To add a language, copy that file to `languages/<code>/audio-control.json` (for example `languages/fr/audio-control.json`), translate the values, and rebuild NodeBB.
