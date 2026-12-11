<p align="center"><img src="docs/logo.svg" alt="StashGifs" width="420"></p>

<p align="center">A <a href="https://stashapp.cc">Stash</a> plugin that turns your library into one endless, looping feed of markers, clips and images.<br>Runs inside your Stash; nothing leaves your network.</p>

<img src="docs/overview.svg" alt="Your Stash library (markers, short videos, images and GIFs, random scene clips, scene previews) feeds one endless feed; what you do on a post is saved back to Stash; StashNet optionally adds performer and tag suggestions and visual search" width="100%">

- **Endless feed:** markers, short videos, images and GIFs, random scene clips and scene previews, mixed into one scroll that keeps loading.
- **Filters:** narrow the feed by performer, tag or studio, or start from one of your saved Stash filters.
- **Works on your library:** favorite, rate, add to the o-count, bookmark markers, and add or remove tags and performers. Everything is saved to Stash, and each post links back to it.
- **Phone, mouse or keyboard:** swipe through it on a phone, or use the keyboard shortcuts on a computer.
- **Optional AI:** performer suggestions, visual search ("red dress", *More like this*) and tag suggestions through [StashNet](https://github.com/evolite/stashnet), on your own hardware.

## Get started

1. In Stash, open **Settings → Plugins → Available Plugins** and add the source `https://surging9143.codeberg.page/index.yml`.
2. Install **StashGifs**.
3. Click **GIFs** in Stash's top bar. The feed opens in a new tab.
4. Open the settings (`…` at the top) to choose what goes into the feed.

## Settings

| Section | What's there |
|---|---|
| **AI** | Performer suggestions, automatic face pop-ups and visual search ([below](#ai-features-optional)). |
| **Content** | What goes into the feed: markers, shorts (by length, tag or folder), images (optionally only from chosen galleries), random scene clips and their length, scene previews. |
| **Playback** | Video quality, watch history (play count and resume time in Stash), auto-scroll. |
| **Filters & search** | What the feed starts with and shows, and how search matches markers, tags and sub-tags. |
| **Display** | What each post shows (title, tags, rating, o-count and so on), and the theme. |
| **Shortcuts** | The keyboard shortcuts (on a computer). |

## Keyboard shortcuts

| Key | Does |
|---|---|
| `↓` / `Space`, `↑` | Next / previous post |
| `→`, `←` | Seek forward / back |
| `K` | Play / pause |
| `M` | Mute / unmute |
| `F` | Favorite |
| `O` | Add to o-count |
| `B` | Bookmark marker |
| `1`–`9`, `0` | Rate (`0` = 10) |
| `Backspace` | Clear rating |
| `?` | Show the shortcuts |

## AI features (optional)

Off by default. They run through the separate **[StashNet](https://github.com/evolite/stashnet)** plugin and an Immich machine-learning container on your own hardware. Setting those up: [StashNet's TL;DR](https://evolite.github.io/stashnet/getting-started/tldr/).

When you turn a feature on in **Settings → AI**, a status line under the toggle checks each step and offers a button for the next one: *Install StashNet*, *Turn on* or *Update StashNet*, then *Build face gallery* or the search index.

**Performers**
- **Suggest performers:** *Add performer* on a post (the `?` chip) shows who is in the frame, including people you don't have yet from StashDB and FansDB. Pick one to add them; *No* leaves them out on that post.
- **Find faces automatically:** while you watch, StashGifs checks the post on screen every few seconds. When it finds a new face, it confirms it across the frames around that moment. If that score reaches your **Pop-up confidence** (40% by default), it pauses the post and shows the suggestions. Closing them resumes playback.

**Search**
- **Search by look:** type what you want to see, such as "red dress", and the feed shows the closest markers, clips and scene moments.
- **More like this:** the sparkles button on a post shows posts that look like it.
- **Suggested tags:** *Add tag* on a video post lists the tags of posts that look like the frame on screen, likeliest first. Needs StashNet 0.9.0 or newer.

What your Stash library needs for these (scrubber sprites, image thumbnails and so on): [Your Stash library](https://evolite.github.io/stashnet/getting-started/stash-library/).

## Development

```sh
pnpm install
pnpm run build   # type-check and bundle into stashgifs/app/
pnpm test
```

The plugin is the `stashgifs/` folder: `stashgifs.yml`, the top-bar button in `stashgifs.mjs`, and the built app in `app/`. Code quality is checked with SonarQube and [fallow](https://docs.fallow.tools/integrations/agent-skills).
