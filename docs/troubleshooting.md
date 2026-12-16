# Troubleshooting

Quick fixes for common problems.

## Why is there no sound when the page opens?

Posts start muted. Press <kbd>M</kbd> to turn sound on, or set **Settings → Playback → Sound at start** to **With sound** or **As I left it**.

## Why is the feed empty?

If you see **Nothing here yet.**, check:

- **Settings → Content:** the content types you want are on.
- **Settings → Filters & search:** **Unrated only** is off.
- **Excluded tags** (same section) don't hide everything. The default is `VR`.

## Why do the ML features not work?

Install [StashNet](https://github.com/evolite/stashnet). A setting marked StashNet is greyed out until StashNet has what it needs (for example its search index or performer gallery); the line under it says what to do.

## Why are some scenes missing from the feed?

A scene that can't play is skipped instead of shown with an error: usually Stash couldn't transcode it to your HD limit. Pick another **Video quality** in Settings → Playback to see it again.

## Why does For you look like Feed?

For you picks posts that look like the ones you like, from StashNet's visual search index. Until you've liked something, while the index is still being built (**Settings → Tools → StashNet**), or once it has shown every pick in a small library, it carries on with the same mix as Feed. See [how For you learns](using/ml.md#how-it-learns).

## How do I get Stash's menu back?

Press <kbd>,</kbd> or click the full screen button. To change how the page opens, set **Settings → Display → Page → Open**.

## How do I see the tour again?

Open the settings (gear button) and click the route icon (Take the tour) at the top.

## Something looks off in my theme

StashGifs takes its colours, panels and corners from your Stash theme. If something looks wrong, use **Report an issue** in Settings (it opens [GitHub](https://github.com/evolite/stashgifs/issues)) or tell your theme's maker.

## Where are my settings saved?

In Stash's plugin settings.
