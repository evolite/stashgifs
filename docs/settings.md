# Settings

Open them with the gear button in the top bar. They're saved in Stash and shared with the standalone app.

## ML

Needs [StashNet](https://github.com/evolite/stashnet). See [ML features](using/ml.md).

| Setting | What it does | Default |
|---|---|---|
| ML features | Turns all ML features on or off. | On |
| — For you: random (%) | Share of For you picked at random, so it learns what else you like (0–50). | 20 |
| — For you: never watched (%) | Share of For you kept for posts you have never watched (0–50). | 20 |
| Placeholder text | Shows "Who's this?" or "Add performer" next to the empty circle after the performers. | On |
| Suggest performers | Suggests who is in the frame when you add a performer. | Off |
| — Find faces automatically | Pauses and suggests when someone new is recognized. | Off |
| — Match confidence (%) | How sure a face match must be to be suggested (25–95). Try 40–60. | 40 |
| — Hide performer search | When adding a performer, shows only the ML suggestions. | Off |
| Visual search | Searches by what is in the picture, and shows More like this on posts. | Off |
| — Suggest tags and studio while playing | Once per post, suggests tags from similar posts and the studio a watermark names. | Off |
| — — Set the studio automatically | Sets the studio when a post has none and its watermark names one. | Off |
| — — Hide tag search | Hides the + for adding tags; use the suggestions instead. | Off |
| — No tags in the search bar | Leaves tags out of the search bar. | Off |
| — No performers in the search bar | Leaves performers out of the search bar. | Off |
| — No studios in the search bar | Leaves studios out of the search bar. | Off |
| — No saved filters in the search bar | Leaves Favorites and saved filters out of the search bar. | Off |

## Content

| Setting | What it does | Default |
|---|---|---|
| Markers | Scene marker clips. | On |
| — Play to scene end | Keeps playing after the marker until the scene ends. | Off |
| Shorts | Short videos, played in full. | On |
| — Short video folder | Shorts must be in this folder, or have one of the selected tags. | Empty |
| — Short video tags | Shorts must have at least one of these tags. | None |
| Images | Images, GIFs and image videos. | On |
| — File types | Comma-separated, e.g. `jpg, png, gif, mp4`. Blank or "all" shows every type. | All |
| — Gallery only | Only shows images that belong to a Stash gallery. | Off |
| — — Galleries | Limits images to these galleries. | Any gallery |
| Random | Long scenes from a random spot. Tag filters and search do not apply. | Off |
| — Marked scenes too | Also picks scenes that have markers. | Off |
| — Clip length (seconds) | How long each random clip plays (1–600). | 20 |
| Scene previews | Hover-preview clips from long scenes. | Off |
| Short video cutoff (seconds) | Videos up to this length count as Shorts; longer ones go to Random and Scene previews (1–600). | 120 |
| Mix | One row for each type that is on (Markers, Shorts, Random, Scene previews, Images): how many each page brings. | Normal |

Mix choices are Fewer, Normal, More and Lots.

## Playback

| Setting | What it does | Default |
|---|---|---|
| Video quality | HD plays full scenes from Stash. Preview clips load fastest. Choose HD, HD up to 4K, 1080p, 720p or 480p. | HD |
| Start with sound | Posts play with sound when the page opens. If the browser blocks sound, they start muted. | Off |
| Watch history | Updates play count and resume time in Stash. | On |
| Auto-scroll | Moves on to the next post by itself. | Off |
| — Move on | Once: each clip plays one time. Minimum time: short clips repeat until the time is up. | Once |
| — Minimum seconds | Shown with Minimum time (1–600). | 10 |
| Auto-hide search bar | Hides the search bar when you scroll down, and shows it when you scroll up. | On |

## Filters & search

| Setting | What it does | Default |
|---|---|---|
| Feeds | Up to two feeds, shown as tabs before Everything. For you shows while ML is on. | For you (with ML) |
| Unrated only | Only shows content without a rating. Markers use their scene's rating. | Off |
| Excluded tags | Hides posts with any of these tags, comma-separated. | VR |
| Marker title search | Finds markers by title, and shows the title on marker posts. | Off |
| Include sub-hierarchy | Tag and studio searches include child tags and studios. | Off |
| Scene / image tags | Also matches the scene's tags, and shows them on marker posts. | Off |
| Performer tags | Also matches performers' tags, and shows them on posts. | Off |

## Display

| Setting | What it does | Default |
|---|---|---|
| Open full screen | Opens without Stash's menu around the feed. | On |
| Title | Shows the scene or image title above the performers. | Off |
| Bookmark | Shows the bookmark button (your "Stashgifs bookmark" tag). | Off |
| O-count | Shows the O-count button on posts. | On |
| View count | Shows the view count badge on posts. | On |
| Rating | Shows the rating button on posts. | On |
| Age | Shows the performer's age at production (marked *) when the date is known. | Off |
| Studio | Shows the studio on posts. | On |
| Rating rings | Fills rings around the performer's photo by the performer's rating. | Off |
| Male | Shows male performers. | On |
| Female | Shows female performers. | On |
| Other | Shows trans, intersex and non-binary performers. Performers with no gender set always show. | On |
