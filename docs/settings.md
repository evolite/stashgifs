# Settings

Open them with the gear button in the top bar. They're saved in Stash. Use the search box at the top to find one. A row with a chevron opens to show its sub-settings, and closes the one that was open. Next to it are your version (opens what's new) and small buttons; hover one to see its name: an arrow when an update is out, the bug to report an issue, Discourse (speech bubbles) and StashNet. **Take the tour** on the right starts the [tour](getting-started/installation.md#take-the-tour) again, and **Shortcuts** at the bottom of the tabs lists the [keyboard shortcuts](using/shortcuts.md).

## General

| Setting | What it does | Default |
|---|---|---|
| Start in | Full screen, Inside Stash, or Last used. | Inside Stash |
| Start (Mobile) | Full screen, or Same as desktop (the **Start in** setting). | Full screen |
| Layout | **Phone** is made for touch: the feed picker at the top left, search, sound and controls in a bar at the bottom, the post buttons in one column on the right, and details in sheets that slide up. **Desktop** is the bar across the top. **Auto** picks Phone on touch screens up to 760 px wide (or 500 px high). Saved in each browser. | Auto |
| Lite mode | Turns off blur and animations so the page runs smoothly on slow devices. **Auto** turns it on for slow devices and when your system asks for less motion; **On** and **Off** force it. Saved in each browser. | Auto |
| Video quality | Original plays full scenes from Stash at their own resolution. Preview (fastest) plays Stash's preview clips. Choose Preview (fastest), Original, or Up to 4K, 1080p, 720p or 480p (Stash converts larger videos, so they take a few seconds to start). | Original |
| Sound | When the page opens: Muted, On, or Last used (muted or not, the way it was when you last left; saved in each browser). If the browser blocks sound, posts start muted. | Muted |
| Watch history | Saves times watched and time watched to the scene in Stash. Where you stopped isn't saved. See [Watch history](#watch-history) below. | On |

## Content

| Setting | What it does | Default |
|---|---|---|
| Markers | Scene marker clips. | On |
| — Play to end of scene | Keeps playing after the marker until the scene ends. | Off |
| Shorts | Short videos, played in full. | On |
| — Folder | Shorts must be in this folder, or have one of the selected tags. | Empty |
| — Tags | Shorts must have at least one of these tags. | None |
| — Max length (seconds) | Videos up to this length count as Shorts; longer ones go to Random clips and Scene previews (1–600). | 120 |
| Images | Images, GIFs and image videos. | On |
| — File types | Comma-separated, e.g. `jpg, png, gif, mp4`. Blank or "all" shows every type. | jpg, png, gif, mp4, m4v |
| — Source | Anywhere, or Galleries only. | Anywhere |
| — Galleries | With Galleries only: the galleries to take images from. Blank allows any gallery. | Any gallery |
| Random clips | Long scenes from a random spot. Tag filters and search do not apply. | Off |
| — Clips from scenes with markers | Also takes random clips from scenes that have markers. Off: those scenes only show through their markers. | Off |
| — Clip length (seconds) | How long each random clip plays (1–600). | 20 |
| Scene previews | Hover-preview clips from long scenes. | Off |

## Interface

### Scrolling

| Setting | What it does | Default |
|---|---|---|
| Scroll speed | How posts move for the mouse wheel, trackpad, arrow keys, J and auto-scroll. **Default**: a smooth animation. **Fast**: a very short one. **Instant**: none. In every speed, each scroll moves one post, even while the last move is running. Touch screens don't change. | Default |

### Size

| Setting | What it does | Default |
|---|---|---|
| Fill screen (phones) | Crops videos and images so they fill a phone held upright, with no black bars. Also in the phone's quick controls. | Off |
| Hide the search bar while scrolling (phones) | The phone's bottom bar slides away as you scroll down and comes back when you scroll up, so posts use the whole screen. Also in the phone's quick controls. | Off |
| UI size | A slider (0–200%) that sizes the post's buttons, its title, studio and performers, and the search bar. 0% hides them. Saved in this browser, so each device can have its own. | 100% |

### Posts

In **Buttons**, drag a button's grip (⠿) to change where it sits in the post's button column, or focus the grip and use the up and down arrow keys.

In **Info → Performers**, **Photo size** sets how big the performer photos are, from Off (names only, with a small ? for Who's this?) to 128 px. The default is 64 px; phones show them a quarter smaller.

| Setting | What it does | Default |
|---|---|---|
| Heart | Always shown, can't be turned off: it's how you like posts. | On |
| Title | Shows the scene or image title above the performers. | Off |
| Studio | Shows the studio on posts. | Off |
| Bookmark | Shows the bookmark button (your "Stashgifs bookmark" tag). | Off |
| O-count | Shows the O-count button on posts. | On |
| View count | Shows the view count badge on posts. | Off |
| Make a marker | Shows the button that makes a Stash marker from a clip post. | Off |
| Rating | Shows the rating button on posts. | On |
| Organized | Shows the button that marks the scene or image as organized (<kbd>V</kbd>). A marker post marks its scene. | Off |
| Open in Stash | Shows the button that opens the scene or image in Stash. | On |
| Age at scene date | Shows the performer's age when the scene was made (marked *), or their age today when the scene has no date. Needs the performer's birthdate in Stash. | On |
| Verified check | Shows a check on performers linked to a stash-box such as StashDB. | On |
| Rating rings | Fills rings around the performer's photo by the performer's rating. | Off |
| Male | Shows male performers. | On |
| Female | Shows female performers. | On |
| Other | Shows trans, intersex and non-binary performers. Performers with no gender set always show. ML performer suggestions skip performers who aren't shown. | On |

## Filters & search

| Setting | What it does | Default |
|---|---|---|
| Search marker titles | Finds markers by title, and shows the title on marker posts. | Off |
| Shuffle Stash filters | Plays a Stash filter in random order, whatever sort it was saved with. Off: keeps the filter's own sort. | On |
| Unrated only | Only shows content without a rating. Markers use their scene's rating. | Off |
| Excluded tags | Hides posts with any of these tags, comma-separated. | VR |
| Scene and performer tags | Lets a marker use its scene's tags, and every post its performers' tags, as well as its own. Nothing changes in your Stash. Turn these on only if your tags are kept apart: tags about the whole scene on scenes, the action in a moment on markers and images, and tags about the person on performers. Otherwise a scene's tag counts for every marker in it and a performer's for every post they're in, so posts can be hidden or tagged in ways that don't fit what's on screen. | |
| — The marker's scene tags | Off, Exclude by (hides a marker when its scene has an excluded tag), Show (marker posts also show their scene's tags, after their own), or Exclude by and show. | Exclude by |
| — Performer tags | Off, Exclude by (hides a post when one of its performers has an excluded tag), Show (posts also show their performers' tags, after their own), or Exclude by and show. | Off |

## StashNet

Everything that uses machine learning (ML), grouped by what it does. ML needs [StashNet](https://github.com/evolite/stashnet); see [ML features](using/ml.md). The StashNet tab sits under Filters & search, its name in the ML colours. Each setting is greyed out until StashNet has what it needs, with a line saying what's missing.

### Feeds

| Setting | What it does | Default |
|---|---|---|
| For you mix (StashNet) | What each page of For you is made of: **Your taste**, **Not seen lately** (your taste, never watched or not in a while) and **Surprise** (anything from your library). Pick Familiar (80 / 10 / 10), Balanced (60 / 20 / 20) or Explore (40 / 30 / 30), or Custom to set Not seen lately and Surprise yourself (0–50 each). | Balanced |
| Auto-scroll drifts (StashNet) | When auto-scroll moves on (by its own Loop once or Interval setting), it goes to a post like the one you watched, then one like that, and so on. Scrolling yourself stops it, until auto-scroll next moves on. While it drifts, the Drifting chip in the search bar steers it ([Drift](using/ml.md#drift)). Needs auto-scroll on. | Off |

### Search

| Setting | What it does | Default |
|---|---|---|
| Search by picture only (StashNet) | Skips the tag, studio and saved filter lookups, so what you type (like `red dress`) finds posts that look like it. Performers are still found by name. | Off |

### Performers

| Setting | What it does | Default |
|---|---|---|
| Suggest performers (StashNet) | Off, When I ask (click the ?), or Auto (types out guesses next to the ? from the start of each post, looks once a second in, and asks by itself when it recognizes someone new; a post where nothing was found isn't looked at again until you reload the page). | Off |
| — Add performers automatically (StashNet) | With Auto, adds a face match you're sure of to a post that has no performers yet, and shows **Undo**. Only performers already in Stash; never on a post that has performers. | Off |
| — Add from confidence (StashNet) | A slider: how sure that match must be (70–99%). 90–95% is marked as suggested. | 90% |
| — Match confidence (StashNet) | A slider: how sure a face match must be to be suggested (25–95%). 40–60% is marked as suggested. | 40% |

### Tags and studios

| Setting | What it does | Default |
|---|---|---|
| Suggest tags (StashNet) | Suggests tags that fit what's on screen, from similar posts. | Off |
| Suggest studios (StashNet) | Reads watermarks and suggests the studio named on screen. | Off |
| — Add tags automatically (StashNet) | Adds the suggested tags that fit best to a post that isn't organized, and shows **Undo**. | Off |
| — Add from fit (StashNet) | A slider: how well a tag must fit, by what similar posts have (50–100%). 80–90% is marked as suggested. | 80% |
| — Auto-set studio (StashNet) | When a post has no studio, or only its host's (like RedGifs), and its watermark names a studio in Stash, sets it without asking. | Off |

## Watch history

With **Watch history** on, StashGifs tells Stash what you watched:

- **Scene previews** don't count: watching one adds no play and no watch time.
- **Times watched** (Stash's play count) goes up by one after 3 seconds of playback, or after Stash's **Minimum play percent** of the scene if that's longer.
- **Time watched** (Stash's play duration) is saved every 30 seconds and when you scroll on.
- **Where you stopped** (Stash's resume point) isn't saved, so short clips don't move where a scene resumes in Stash's player.
- **Markers** add time watched to their scene, but don't add to times watched, so they don't move scenes up in Stash's recently watched.
- This applies to scenes, short videos and snippets.
- Time paused, loading or in another tab doesn't count. Scrolling back to a post counts it again.
- Images have no plays in Stash, so they're not recorded.
- With **Track activity** off in Stash's Settings → Interface, nothing is recorded, whatever this switch says.