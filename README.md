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

Includes detailed customization!

## AI performer suggestions (optional)

Off by default. Click `?` on a post and StashGifs suggests who is in the frame, including people you don't have yet from StashNet's external databases. The face recognition runs on your own hardware through the separate **[StashNet](https://github.com/evolite/stashnet)** plugin and an Immich machine-learning container; nothing leaves your network.

With *Find Faces Automatically* on, the `?` of the post you're watching spins while StashGifs checks the frame every few seconds. When it recognises someone new (40% or more by default; set *Automatic Pop-Up From* in settings), it pauses the post and shows the suggestions; closing them resumes playback.

**Setup**: turn on *AI Performer Suggestions* in StashGifs settings. The status line below the toggle checks each step and offers a button for the next one:
1. **StashNet installed, turned on and up to date**: *Install StashNet*, *Turn on* or *Update StashNet* do it from the plugin source StashGifs came from. If you installed StashGifs some other way, add StashNet in Stash → Settings → Plugins.
2. **Immich ML reachable**: start the container (see the [StashNet README](https://github.com/evolite/stashnet)); the address is in StashNet's plugin settings.
3. **Faces learned**: *Build face gallery*.

Quality validated using SonarQubes Static Code Analyzer and [fallow](https://docs.fallow.tools/integrations/agent-skills) .
