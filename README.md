# StashGifs

![Quality Gate](https://img.shields.io/badge/quality%20gate-passed-brightgreen)

A hobby project that turns your stash into an endless scroll of looping content.

## Getting Started

Install it via Stash's plugin system using the `index.yml` file. - https://surging9143.codeberg.page/index.yml

## Features

- **Endless feed** - Scroll through your markers, gifs, and short clips in a continuous feed that loads more content as you go.
- **Configurable** - Select the content yyou want, including random scene positons, markers, images and short form videos. aswell as options such as auto-scroll.
- **Filtering** - Narrow down content by performers, tags, or use your saved Stash filters to find exactly what you're looking for.
- **Interactions** - Favorite content with a tap, add tags to content, rate scenes and images. Each post links back to the content in Stash.
- **Keyboard shortcuts** - `K` play/pause, `M` mute, `F` favorite, `O` o-count, `B` bookmark, arrow keys to step and seek, `1`-`9`/`0` to rate (rating keys can be turned off in settings). Press `?` for the full list.
- **Mobile-friendly** - Touch-optimized interface that works on phones and tablets.
- **AI performer suggestions (optional)** - Click `?` on a post to get face-matched performer suggestions, or let StashGifs find new faces automatically while you watch.
- **Visual search and tag suggestions (optional)** - Search by what's in the picture, find *More like this*, and get tag suggestions for what's on screen when you add a tag.

Includes detailed customization!

## AI performer suggestions (optional)

Off by default. Click `?` on a post and StashGifs suggests who is in the frame, including people you don't have yet from StashNet's external databases. The face recognition runs on your own hardware through the separate **[StashNet](https://github.com/evolite/stashnet)** plugin and an Immich machine-learning container; nothing leaves your network.

With *Find Faces Automatically* on, the `?` of the post you're watching spins while StashGifs checks the frame every few seconds. When it recognises someone new (40% or more by default; set *Automatic Pop-Up From* in settings), it pauses the post and shows the suggestions; closing them resumes playback.

**Setup**: turn on *AI Performer Suggestions* in StashGifs settings. The status line below the toggle checks each step and offers a button for the next one:
1. **StashNet installed, turned on and up to date**: *Install StashNet*, *Turn on* or *Update StashNet* do it from the plugin source StashGifs came from. If you installed StashGifs some other way, add StashNet in Stash → Settings → Plugins.
2. **Immich ML reachable**: start the container (see the [StashNet README](https://github.com/evolite/stashnet)); the address is in StashNet's plugin settings.
3. **Faces learned**: *Build face gallery*.

## Visual search and tag suggestions (optional)

Off by default; turn on *Visual search* in StashGifs settings. It also runs through [StashNet](https://github.com/evolite/stashnet) and Immich ML, on your own hardware.

- **Search by look**: type what you want to see, such as "red dress", and the feed shows the closest markers, clips and scene moments.
- **More like this**: the sparkles button on a post shows posts that look like it.
- **Suggested tags**: *Add tag* on a video post shows the tags of posts that look like the frame on screen, the likeliest first, with their share. Tags the post already has are left out; click one to add it.

The status line below the toggle checks the setup the same way, and builds the search index with *Build search index*. StashNet 0.9.0 or newer is needed to suggest tags from the frame on screen. An older StashNet suggests from the post's saved picture instead, and both the status line and the *Add tag* box say to update it.

What your Stash library needs (scrubber sprites, image thumbnails and so on): [StashNet docs](https://evolite.github.io/stashnet/getting-started/stash-library/).

Quality validated using SonarQubes Static Code Analyzer and [fallow](https://docs.fallow.tools/integrations/agent-skills) .
