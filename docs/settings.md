# Settings

Open them with the gear button in the top bar. They're saved in Stash. Use the search box at the top to find one. A row with a chevron opens to show its sub-settings, and closes the one that was open. Next to it are your version (opens what's new) and small buttons; hover one to see its name: an arrow when an update is out, the route icon to start the [tour](getting-started/installation.md#take-the-tour) again, StashNet, Discourse (speech bubbles) and the bug to report an issue.

## General

Machine learning (ML) needs [StashNet](https://github.com/evolite/stashnet); see [ML features](using/ml.md). Settings that use it sit in the tab they belong to, marked **StashNet**. Each is greyed out until StashNet has what it needs, with a line saying what's missing.

| Setting | What it does | Default |
|---|---|---|
| Open | Full screen, With Stash's menu, or As I left it. | With Stash's menu |
| Open on phones | Full screen, or Same as above (the **Open** setting). | Full screen |
| Lite mode | Turns off blur and animations so the page runs smoothly on slow devices. **Automatic** turns it on for slow devices and when your system asks for less motion; **On** and **Off** force it. Saved in each browser. | Automatic |
| Watch history | Saves plays, play time and resume points to Stash, like Stash's own player. See [Watch history](#watch-history) below. | On |

## Content

| Setting | What it does | Default |
|---|---|---|
| Markers | Scene marker clips. | On |
| — Play to scene end | Keeps playing after the marker until the scene ends. | Off |
| Shorts | Short videos, played in full. | On |
| — Shorts folder | Shorts must be in this folder, or have one of the selected tags. | Empty |
| — Shorts tags | Shorts must have at least one of these tags. | None |
| Short video cutoff (seconds) | Videos up to this length count as Shorts; longer ones go to Random and Scene previews (1–600). | 120 |
| Images | Images, GIFs and image videos. | On |
| — File types | Comma-separated, e.g. `jpg, png, gif, mp4`. Blank or "all" shows every type. | All |
| — Images from | Anywhere, or Galleries only (optionally picked galleries). | Anywhere |
| Random clips | Long scenes from a random spot. Tag filters and search do not apply. | Off |
| — Marked scenes too | Also picks scenes that have markers. | Off |
| — Clip length (seconds) | How long each random clip plays (1–600). | 20 |
| Scene previews | Hover-preview clips from long scenes. | Off |

### For you

| Setting | What it does | Default |
|---|---|---|
| For you mix (StashNet) | What each page of For you is made of: **Your taste**, **Not seen lately** (your taste, never watched or not in a while) and **Surprise** (anything from your library). Pick Familiar (80 / 10 / 10), Balanced (60 / 20 / 20) or Explore (40 / 30 / 30), or Custom to set Not seen lately and Surprise yourself (0–50 each). | Balanced |

## Playback

| Setting | What it does | Default |
|---|---|---|
| Video quality | Original plays full scenes from Stash at their own resolution. Preview clips load fastest. Choose Preview clips, Original, or HD up to 4K, 1080p, 720p or 480p (Stash converts larger videos, so they take a few seconds to start). | Original |
| Sound at start | Muted, With sound, or As I left it (muted or not, the way it was when you last left; saved in each browser). If the browser blocks sound, posts start muted. | Muted |

## Filters & search

| Setting | What it does | Default |
|---|---|---|
| Unrated only | Only shows content without a rating. Markers use their scene's rating. | Off |
| Excluded tags | Hides posts with any of these tags, comma-separated. | VR |
| Excluded tags also checks | The marker's scene tags, and performer tags. Turn them on only if your tags are set up for it: a tag on a scene counts for every marker in it, and a tag on a performer counts for every post they're in, so excluding one can hide far more than you expect. | As Also show tags from was |
| Marker title search | Finds markers by title, and shows the title on marker posts. | Off |
| Search only by what's in the picture (StashNet) | Skips the tag, performer, studio and saved filter lookups, so what you type (like `red dress`) finds posts that look like it. | Off |

## Display

| Setting | What it does | Default |
|---|---|---|
| Heart | Always shown, can't be turned off: it's how you like posts. | On |
| Title | Shows the scene or image title above the performers. | Off |
| Edit button | A pen in the post's buttons that opens the editor for tags and performers, like the + after the tags or E. | Off |
| Studio | Shows the studio on posts. | Off |
| Bookmark | Shows the bookmark button (your "Stashgifs bookmark" tag). | Off |
| O-count | Shows the O-count button on posts. | Off |
| View count | Shows the view count badge on posts. | Off |
| Make a marker | Shows the button that makes a Stash marker from a clip post. | Off |
| Rating | Shows the rating button on posts. | On |
| Open in Stash | Shows the button that opens the scene or image in Stash. | On |
| Age | Shows the performer's age at production (marked *) when the date is known. | Off |
| Rating rings | Fills rings around the performer's photo by the performer's rating. | Off |
| "Add performer" text | Shows "Add performer" next to the empty circle after the performers. With ML performer suggestions on, "Who's this?" always shows there. | On |
| Male | Shows male performers. | On |
| Female | Shows female performers. | On |
| Other | Shows trans, intersex and non-binary performers. Performers with no gender set always show. ML performer suggestions skip performers who aren't shown. | On |
| Also show tags from: the marker's scene | Marker posts also show their scene's tags, after their own. | Off |
| Also show tags from: performers | Posts also show their performers' tags, after their own. Turn these on only if your tags are set up for it: a scene's tags show on every marker in it and a performer's tags on every post they're in, so posts can show tags that don't fit what's on screen. | Off |

### Suggestions

These need ML: see [General](#general).

| Setting | What it does | Default |
|---|---|---|
| Suggest performers (StashNet) | Off, When I ask (click the circle), or Automatically (also types out guesses next to the circle and asks by itself when it recognizes someone new). | Off |
| — How often it checks (StashNet) | With Automatically: Once (one look when a post starts), Relaxed (again after 2, 4 and 8 seconds, then stops) or Aggressive (every 2 seconds for a minute). Guesses type out only just before a look. | Relaxed |
| — Match confidence (%) (StashNet) | How sure a face match must be to be suggested (25–95). Try 40–60. | 40 |
| Suggest tags and studio while playing (StashNet) | Suggests tags from similar posts and the studio a watermark names. | Off |
| — Set the studio automatically (StashNet) | When a post has no studio, or only its host's (like RedGifs), and its watermark names a studio in Stash, sets it without asking. | Off |
| Add only from suggestions (StashNet) | Hides the + after the tags, so you add from the ML suggestions. The editor (E) still has search. | Off |



## Watch history

With **Watch history** on, StashGifs tells Stash what you watched:

- **Scenes, short videos and snippets** count a play after 3 seconds of playback, or after Stash's **Minimum play percent** of the scene if that's longer. Their play time and resume point are saved every 30 seconds and when you scroll on.
- **Markers** add play time and a resume point at the marker's spot in the scene, but no play, so they don't move scenes up in Stash's recently watched.
- Time paused, loading or in another tab doesn't count. Scrolling back to a post counts it again.
- Images have no plays in Stash, so they're not recorded.
- With **Track activity** off in Stash's Settings → Interface, nothing is recorded, whatever this switch says.