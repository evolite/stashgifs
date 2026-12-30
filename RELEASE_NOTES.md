# Release notes

What users see: the GitHub release page and the in-app "What's new" dialog.

Written by hand for each release, user-facing changes only (new things, visible improvements, fixes people
would notice). Internal work (refactors, API changes, performance plumbing, tests, CI) does not belong here:
the commit-derived history is in CHANGELOG.md.

To release: add a `## [x.y.z] - YYYY-MM-DD` section at the top. Start it with `### Highlights`: one to four short
bullets about the main things only. The GIFs page shows just those in its "What's new" card (a test fails without
them). Then `### Features` and `### Bug Fixes` with the full list, for the GitHub release.
A version without a section gets a one-line "maintenance release" note.

## [11.26.4] - 2026-12-30

### Highlights

- On TV browsers, sound no longer turns itself off after a few posts.
- The top bar hides more reliably as you scroll down.

### Bug Fixes

- On TV browsers, such as TvBro on Android TV, the sound turned off after a few posts and had to be turned on again.
- The top bar could stay on screen: on older Android TV browsers, or after one of its buttons was used.
- Videos you have scrolled away from stop loading.

## [11.26.3] - 2026-12-28

### Highlights

- On phones, the search bar no longer covers a post's date, tags and progress line when it hides on scroll.
- Only one "Add feed" button shows at a time.

### Bug Fixes

- With "hide the search bar while scrolling" on, the visible bar covered the post's date, tags and progress line.
- With no feeds of your own, the top bar showed "Add feed" twice.

## [11.26.2] - 2026-12-28

### Highlights

- Maintenance release: nothing changes in how it works.

## [11.26.1] - 2026-12-28

### Highlights

- Typing a file type like *.webm now works.
- The page no longer goes blank if the screen switches to the phone layout during the tour.

### Bug Fixes

- File types written like `*.webm` in settings were ignored, including ones already saved.
- Switching to the phone layout during the desktop tour no longer blanks the page.
- A badly formed gallery, shorts tag, shorts folder or file type value in the plugin's settings no longer crashes the page.

## [11.26.0] - 2026-12-28

### Highlights

- Double-click a post to favorite it.
- The heart now shows in lite mode too.
- On a TV remote, the top bar can hide again when you move the feed with the arrows.

### Features

- Double-click a post to favorite it.
- The heart now shows in lite mode.

### Bug Fixes

- Moving the feed with the arrow keys or a TV remote drops focus from the top bar, so it can hide.
- Without StashNet installed and on, StashGifs no longer asks it, so Stash logs no errors.

## [11.25.0] - 2026-12-22

### Highlights

- Phones can now hide the search bar while scrolling: it slides away going down and returns going up (off by default).

### Features

- Hide the search bar while scrolling (phones), in Settings → Interface → Size, the phone settings sheet and the quick controls.

### Bug Fixes

- On phones with Full screen off, the page now sits exactly between Stash's navigation and the screen edge, so the search and settings buttons can be tapped in portrait and rotating no longer leaves it misplaced.
- Rotating a phone no longer hides the search bar.

## [11.24.0] - 2026-12-21

### Highlights

- Sound no longer drops after a few swipes on Android phones
- A scene stays out of your feed for longer, from the very start of a session

### Features

- Phones and tablets other than iPhone and iPad now reuse their video players the way iPhones do, so the browser keeps allowing sound as you swipe
- The message shown when a browser turns the sound off is now readable
- Posts of the same scene are held apart by at least 10 posts from the start of a session, instead of a gap that grew slowly

## [11.23.0] - 2026-12-21

### Highlights

- Performers and tags can be added automatically when ML is confident enough (off by default, with Undo)
- When your browser turns the sound off, a message tells you to tap the sound button

### Features

- Auto add: a face match at or over the confidence you choose is added to a post with no performers, and suggested tags at or over the chosen fit are added to a post that isn't organized. Each shows Undo and stops after 50 a session. Off by default
- When the browser refuses to play sound (some phone browsers do after a few swipes), a message says so and points to the sound button

## [11.22.0] - 2026-12-21

### Highlights

- Feeds now loop: when you reach the end (say, a short Favorites list), it starts again in a new order instead of stopping
- The same scene no longer comes back a few posts later at a different point
- Performers are spread further apart in the feed

### Features

- When a feed runs out it restarts with a new shuffle, holding back the last few posts so nothing replays right away. A feed that matches nothing still says so
- Posts from the same scene (markers, snippets, short clips) are kept apart, by a gap that fits the size of your library
- The gap between posts with the same performer grows from 5 to 8, and shrinks for small libraries so a short feed never stalls

## [11.21.0] - 2026-12-20

### Highlights

- Performer age now shows on posts by default (Settings → Posts → Info → Age at scene date)
- The check on performers linked to a stash-box can be turned off (Settings → Posts → Info → Verified check)

### Features

- Age is on by default, for everyone: it shows the performer's age when the scene was made (marked *), or their age today when the scene has no date. It needs the performer's birthdate in Stash. Turn it off in Settings if you don't want it
- Verified check setting (on by default): hides or shows the check on performers linked to a stash-box such as StashDB, on both the desktop and phone layouts

## [11.20.0] - 2026-12-20

### Highlights

- A performer you add from Who's this? is now filled in from their stash-box (birthdate, measurements, aliases and more)
- When Who's this? finds no one, it zooms in on the frame and boxes the faces it looked for
- A new Organized button on posts (off by default), with the V shortcut
- Stash filters play shuffled instead of in their own sort order (turn off in Settings → Filters & search)

### Features

- New performers created by Who's this? are scraped from their stash-box: gender, birthdate, country, ethnicity, hair and eye colour, height, weight, measurements, career, tattoos, piercings, aliases, links and details. If scraping fails, the performer is still added with just the basics
- Who's this? boxes the faces it looked for on a zoomed-in frame when it finds no one, and says "No face found" when none is clear enough
- Organized button on scene, marker and image posts (Settings → Posts → Buttons, off by default), and the V shortcut
- Shuffle Stash filters (Settings → Filters & search, on by default): Stash filters play in random order, whatever sort they were saved with. Off keeps the filter's own sort

## [11.19.1] - 2026-12-19

### Highlights

- The cover image no longer shows around a video that has a different shape

### Bug Fixes

- The cover image no longer shows around a video that has a different shape

## [11.19.0] - 2026-12-19

### Highlights

- A spinner now shows while a video is still loading
- Phones: the Who's this? card is smaller and sits under the feed menu, clear of the buttons

### Features

- A spinner shows over a video that is waiting for data, and the page's own loading spinner no longer goes missing on slower devices
- Phones: the Who's this? card is smaller and sits under the feed menu, clear of the buttons

### Bug Fixes

- Phones: the verified check on a performer's picture is at its bottom right again, instead of the bottom left

## [11.18.0] - 2026-12-19

### Highlights

- Phones: new Fill screen switch in the quick controls, so videos and images fill an upright screen
- iPhone and iPad: sound should now stay on while you scroll and with auto-scroll

### Features

- Fill screen (phones, off by default): crops videos and images to fill the screen held upright, with no black bars

### Bug Fixes

- iPhone and iPad: the video players your first tap unlocks are reused, so the feed should no longer go silent after a while
- Phones: tapping the speaker while the browser keeps the page silent turns sound on instead of muting it

## [11.17.0] - 2026-12-19

### Highlights

- New: Scroll speed in Settings → Interface: Default, Fast or Instant

### Features

- Scroll speed replaces the Fast scrolling switch: Default is smooth, Fast has a very short animation, Instant has none. If you had Fast scrolling on, you're on Fast

## [11.16.0] - 2026-12-19

### Highlights

- One scroll of a mouse wheel or trackpad now moves one post, even while the last move is still running
- Fast scrolling (Settings → Interface) is now quicker still, with a very short animation

### Features

- Scrolling with a mouse wheel, trackpad, arrow keys or J moves one post per scroll without waiting for the last move to finish
- Fast scrolling, off by default, moves between posts with a very short animation

## [11.15.0] - 2026-12-19

### Highlights

- New: Fast scrolling, in Settings → Interface, moves one post per wheel or trackpad scroll, as fast as you scroll
- Fixed videos that stayed paused until you left the page and came back
- Fixed lists like favorites opening at their end, and saved filters ignoring some of their conditions

### Features

- Fast scrolling: a switch (off by default) where each wheel or trackpad scroll goes one post on, even while the last move is still running

### Bug Fixes

- Videos further down the feed no longer stay paused when you reach them
- A short list, such as a few favorites, starts at its first post instead of its end
- Saved filters keep their Group, StashDB ID, captions and pHash distance conditions
- Saved scene filters show previews when only Scene previews is on
- Watching a scene preview no longer adds a play or watch time in Stash
- Scenes without a title show their file name
- The feed adjusts its height when the page around it changes

## [11.14.2] - 2026-12-18

### Highlights

- Phones: the rating stars no longer pop out on their own

### Bug Fixes

- Touch screens: the rating stars and the volume slider only open when tapped, not when a tap leaves the button "hovered"

## [11.14.1] - 2026-12-18

### Highlights

- Phones show the same post buttons as desktop, in your order
- Phones: an edit pen before the tags, and UI size works
- Phones get their own short tour

### Bug Fixes

- Phone layout: the post buttons are the desktop's, so Settings → Interface → Buttons (which show, and their order) applies
- Phone layout: the tags line starts with the edit pen, which opens the post for editing
- Phone layout: UI size sizes the buttons, the post info and the search bar, and 0% hides them
- Phone layout: the edit boxes for studio, performers and tags fill the sheet instead of shrinking
- Phone layout: the tour explains taps and swipes and the controls instead of walking through every settings tab

## [11.14.0] - 2026-12-18

### Highlights

- Phones: settings slide up from the bottom with just the ones you need there
- All settings is one tap further, in the same sheet

### Features

- Phone layout: Settings opens a sheet with Playing (video quality, sound, lite mode), In the feed (markers, shorts, images, unrated only) and Looks (UI size, layout), then All settings, an update link when there is one, and the version

## [11.13.0] - 2026-12-18

### Highlights

- Phones get a layout of their own, made for your thumb
- Pick your feed at the top left; search, sound and controls sit at the bottom
- Swipe left for a post's details, double-tap to heart it
- On iPhone the video reaches the top of the screen, clear of the home bar

### Features

- Phone layout: the video fills the screen with only the feed picker on top; search, sound and controls are in one bar at the bottom
- Phone layout: heart, rating, O count and bookmark in one column on the right; faces, names, studio, title and tags in short lines on the left
- Phone layout: search, a post's details (performers, Who's this?, tags, editing, Open in Stash) and controls open as sheets that slide up; pull one down to close it
- Phone layout: double-tap a post to heart it, swipe left for its details
- Settings: Layout (Auto, Phone or Desktop), saved in each browser; Auto picks Phone on touch screens
- The tour points at the phone layout's buttons on phones

### Bug Fixes

- iPhone: the page uses the whole screen, and the bottom bar keeps clear of the home bar

## [11.12.0] - 2026-12-18

### Highlights

- StashNet settings have their own tab, grouped by what they do
- Choose how big performer photos are on posts, or turn them off
- Sound no longer gets stuck on muted after a reload or on phones
- Phones: the drift panel opens properly and Who's this? is smaller

### Features

- Settings: a StashNet tab under Filters & search holds every setting that uses machine learning, in Feeds, Search, Performers, and Tags and studios
- Settings: Show on posts is split into Buttons (drag to reorder) and Info (title, studio, performers)
- Settings: Photo size for performer photos on posts, from Off (names only, with a small ? for Who's this?) to 128 px
- Who's this?: the ? with no match opens the performer editor
- Performer photos and empty faces sit on the theme's surface, never on the video

### Bug Fixes

- When the browser blocks sound, the post plays muted and the sound button shows it; the first click or key brings sound back, and your Sound setting is no longer switched to muted
- Phones: the drift panel is a bottom sheet you can scroll, instead of opening off the top of the screen
- Phones: Who's this? is smaller, so the post still shows around it
- Automatic Who's this? looks 2.5 seconds in, then again at 5 and 9 seconds before giving up on a post
- A performer made in Who's this? gets their face from the frame again

## [11.11.0] - 2026-12-17

### Highlights

- StashNet no longer shows as missing for half an hour after it was updating or busy for a moment
- Settings has a Check again button to ask StashNet straight away

### Features

- Settings → Check again asks StashNet straight away
- Drift follows the auto-scroll setting instead of a 10-second rule

### Bug Fixes

- A StashNet that didn't answer once (while updating or reloading) is asked again after 15 seconds instead of being shown as missing for 30 minutes

## [11.10.0] - 2026-12-17

### Highlights

- Auto-scroll can drift: after a post you watch through, it goes on to posts like it. Tap the Drifting chip to steer it
- A UI size slider, and drag to reorder the post buttons
- Settings are reorganised, with an Interface tab, clearer names and a shorter tour
- Bigger performer faces; More like this is gone, now that drift finds look-alikes

### Features

- Auto-scroll drifts (Settings → General, needs StashNet): after a post watched to the end for 10 seconds, auto-scroll goes on to posts like it until you scroll yourself
- While it drifts, a Drifting chip in the search bar steers it by the post's performers, tags, studio and kind
- UI size slider in Settings → Interface, saved in each browser: sizes the post buttons, the post info and the search bar, and 0% hides them
- Drag the post buttons in Show on posts to change their order
- Performer faces are bigger (64 px, 48 on phones), and Who's this? types its question before guessing
- The empty search box suggests tags and performers to try; with StashNet it says Search anything
- When search or the settings search finds nothing, a link asks for it on GitHub
- Settings: Display is called Interface and sits before Filters & search; Suggest tags and studios are two switches; Match confidence is a slider; Video quality and Sound sit under General
- New post defaults: rating, O-count and open in Stash on; title, studio, views, bookmark and make a marker off
- The tour is one line per step and lists only the buttons that are on
- The More like this button and its S key are gone

### Bug Fixes

- A manual scroll no longer lands on a drift look-alike
- Watch history no longer saves a resume point, so a scene doesn't jump to where you left the feed when you open it in Stash
- Search by picture only still finds performers by name
- UI size keeps the buttons and post info beside portrait videos
- Phones and tablets no longer show keyboard shortcuts
- Stash's deprecated GraphQL fields are no longer used
- Fewer StashNet calls: one look-alike search per post, shared by drift and For you

## [11.9.0] - 2026-12-16

### Highlights

- Performers show as a stack of faces, ending in a ? that asks Who's this?
- One pen before the tags edits a post's performers and tags
- On desktop the buttons sit beside the video, and the sound button is in the top bar
- Version, tour, StashNet and Report an issue sit in the settings top bar

### Features

- Performers show as a stack of up to three faces, then their names
- With ML on, a ? in the ML colours ends the face stack and asks Who's this?; with ML off, a dotted ? opens the editor
- A performer added without a picture gets their face from the frame (ML on)
- One pen before the tags edits everything, replacing the Who's this? circle and the Edit button; click outside to close it
- On desktop the buttons sit beside the video, and the info follows its edges
- The sound button is in the top bar, with a volume slider like Stash's player
- Open in Stash is back in the button column, with its own Show on posts chip
- The bookmark button is back, off by default
- Make a marker is a Show on posts chip, off by default
- Studio, view count and O-count are off on posts by default
- Tags get their own small hover card
- ML has its own look, with fixed aurora colours
- Version, tour, StashNet, Discourse and Report an issue sit in the settings top bar; the About tab and Done button go
- Opening a settings section closes the other open one

### Bug Fixes

- Tag suggestions work on markers and images
- The progress bar spans only the video, and seeking back no longer counts as finished
- Posts that can't play are skipped instead of showing "This video can't be played here"
- Changing video quality no longer shifts the page
- Clicking a top bar button no longer keeps the bar from hiding or leaves it looking pressed
- The page goes edge to edge outside full screen
- The open search chip uses the theme's accent, not Stash's default blue
- Watch history explains times watched and time watched in plain words, and no longer changes where a scene resumes in Stash
- Smaller performer pictures, names, tags and buttons on phones

## [11.7.0] - 2026-12-16

### Highlights

- Video quality now limits every scene post: Preview clips plays scenes at 480p, and HD limits never fall back to the original file
- Settings → Open on phones: the GIFs page opens full screen on phones by default

### Features

- Open on phones setting, full screen by default

### Bug Fixes

- Preview clips played scene snippets and short-form posts at full size (often 4K); they now play at 480p
- With an HD up to … limit, a scene above it no longer falls back to the original file when its transcode fails
- Who's this? is centred on phones, also under Rounded Yellow and Slashdir
- Studio and performer hover cards are the same size as Stash's own, with the studio logo fitting its card

## [11.5.2] - 2026-12-16

### Highlights

- Watching a post adds to its scene's play time and play count in Stash again
- Settings → Advanced: show scene and performer tags on posts, and hide posts by them

### Bug Fixes

- Watch history records plays again, following Stash's Track activity and Minimum play percent settings
- Markers add play time and a resume point to their scene, but not a play
- Seconds spent loading don't count as watched
- Excluded tags check the marker's scene tags by default, so excluding a scene's tag like VR hides its markers
- Turning on Also show tags from no longer changes what excluded tags hide
- The tag settings say what they add, and that your tags need to be kept apart by scene and performer
- The settings tour sums up what each section is for

## [11.5.1] - 2026-12-16

### Highlights

- Without StashNet, its links go to the StashNet thread on Discourse

### Bug Fixes

- StashNet links and badges no longer lead to a missing page when StashNet isn't installed
- The Settings footer link is called StashNet

## [11.5.0] - 2026-12-16

### Highlights

- Follows more of your Stash settings, like SFW mode and studio as text
- Settings → Shortcuts shows the rating keys for your rating system
- Looks right with more themes, like Refract and Pulsar

### Features

- SFW content mode turns the O button into a thumbs-up Like, as on Stash's own pages
- Show child tag content and Show child studio content decide whether filtering by a tag or studio includes its children (excluded tags always hide their children)
- Search chips read as a sentence: "with" and "and" between performers, "by" and "or" for studios

### Bug Fixes

- The search box is one round pill under themes that restyle every text field (Pulsar, Pulsar Light, BlackHole)
- No extra focus ring inside the search box and edit boxes with Refract
- Performers aren't boxed in with Refract

## [11.4.0] - 2026-12-16

### Highlights

- A new tour welcomes everyone once, and ends with a thanks card however you leave it
- Your two feeds start empty: pick a favorite, saved search or Stash filter with + Add feed
- StashNet settings turn on by themselves once StashNet is ready, and say what's missing until then
- Settings has a General tab, and a link to StashNet's tools

### Features

- The tab that mixes everything is called Feed, and it's the default for everyone
- Video quality: "HD" is now Original, and it's the default
- Settings that use StashNet are marked with a StashNet badge in the tab they belong to
- Sound at start: Muted, With sound, or As I left it
- Search only by what's in the picture replaces Search shows
- Edit mode: the title is editable, and the studio, performer and tag boxes open upwards instead of pushing the post around
- Also match warns that scene and performer tags count for every marker and post
- The search box in Settings sits on the left

### Bug Fixes

- Auto-scroll shows when it's on, also with themes that restyle every button (like Refract)
- Performer and tag hover cards show above the edit boxes
- The decimal rating box lines up with the rest of the post
- The tour's Discourse link works, and the Performers and tags step outlines only the caption

## [11.3.2] - 2026-12-16

### Highlights

- Search's dropdown shows suggestions first, then your favorites and saved searches
- Settings: Your feeds comes first, with shorter notes and every row lined up
- Edit mode closes when you click anywhere outside it

### Bug Fixes

- With Stash Star Rater, the stars no longer shift under the pointer while you pick a rating
- Switches, fields and drop-down arrows line up in one column in every settings row
- The settings footer no longer says "Saved in Stash"

## [11.3.0] - 2026-12-16

### Highlights

- Opens with Stash's menu after this update (pick Full screen again in Settings → Display → Open)
- Who's this? shows a real confidence for every suggestion, a clear "No photo" state and face-on photos first
- Half stars: click the left half of a star
- Performer pictures no longer flash empty when you scroll back

### Features

- After this update the GIFs page opens with Stash's menu once; Settings → Display → Open is reset to With Stash's menu, and a later choice sticks.
- With half or finer star ratings, clicking the left part of a star sets that part; clicking the rating you have clears it.
- "Set the studio automatically" also replaces a host studio like RedGifs when the watermark names a studio in Stash, and says so.
- Auto-scroll and Settings fill with your theme's colour while on.

### Bug Fixes

- Who's this? keeps the real face score when a handle is read on screen (at least 90%, not 99%), and the confidence chip says how it's made up.
- People found only by a name or @handle on screen get a confidence.
- Who's this? shows "No photo" when there is none, shows face-on StashDB and FansDB photos first, and Let me check keeps the photo you were on.
- Performer pictures show the first letter while loading and no longer flash empty when you scroll back; performers without a photo show their letter.
- The editor shows the post's tags and tag search when "Add only from suggestions" is on.
- Edit mode has no extra done buttons, and the studio, performer and tag fields line up.
- The rating picker and volume slider are the same panel, line up with each other and stay put when you rate.

## [11.2.1] - 2026-12-16

### Highlights

- Saved filters that use Organized, Orientation, Is missing and similar fields load again

### Bug Fixes

- Saved-filter feeds that use Organized, Performer favorite, Interactive, Has markers, Is missing, Orientation or Duplicated load instead of failing with "Couldn't load more posts".

## [11.2.0] - 2026-12-16

### Highlights

- The GIFs page opens with Stash's menu by default (full screen is still a choice in Settings → Display → Open)
- The settings window keeps one height, with even text and a blurred page behind it
- Shortcuts are shown in columns when there's room

### Features

- The GIFs page opens with Stash's menu around the feed by default. If you chose how it opens before, your choice stays.

### Bug Fixes

- The settings window keeps the same height on every tab instead of jumping.
- Setting names, shortcuts and drop-downs use the same text size as the tab list and search.
- The page behind the settings window is blurred (not in lite mode).
- Shortcut groups flow into columns on wide screens, so the list doesn't need a scrollbar.

## [11.1.2] - 2026-12-16

### Highlights

- Half stars work in the rating picker: click a star again to take half off, as in Stash
- Bigger stars, centred on the star button and its rating

### Bug Fixes

- The rating picker stays open with half or finer stars, so clicking a star again takes off part of it; with whole stars it closes after one click.
- The rating picker's stars are bigger, and the picker is centred on the star button and the rating under it.

## [11.1.1] - 2026-12-16

### Highlights

- The rating picker is cleaner: no box behind the star you point at, and no gap beside the stars

### Bug Fixes

- The rating picker has no hover box behind a star and no number beside the stars, so it doesn't jump in width or leave a gap.

## [11.1.0] - 2026-12-16

### Highlights

- Ratings follow Stash's rating system: stars at your precision, or decimal
- Who's this? is redesigned: the photo fills the card, with confidence, links and what was read on screen
- For you learns from every feed by how posts look, and keeps learning after you delete something
- Suggested studios that aren't in Stash yet link to their StashDB page

### Features

- Ratings use Stash's own rating picker and follow Settings → Interface → Rating system (stars at your precision, or decimal). Number keys rate 1-5 stars, or 1-9 and 0 with decimal ratings.
- Who's this? shows the photo across the whole card, the name, a confidence chip (hover it to see how the score is made up) and No, Yes and Let me check in one row.
- Who's this? puts links read on screen (handles, profiles, studio sites) in one row above the name, and the lines read on screen behind a captions button next to (i).
- Who's this? details (i) show where tattoos and piercings are, next to a short list of stats.
- While photos load, Who's this? shows the post's own frame blurred behind the card and one of Stash's default performer pictures; a Stash performer's own photos show right away.
- Who's this? types guesses only while it's looking, and a new How often it checks setting.
- For you learns from every feed by how posts look: posts watched longer than most of a similar length count as liked, and your ratings are judged against how you usually rate.
- A suggested studio that isn't in Stash yet is one pill with a NEW mark and a link to its StashDB page.
- Performers, studios and tags added by hand drop in and glow like accepted suggestions.
- Settings: every setting with sub-settings is a collapsible group, and the Display tab is tidier.

### Bug Fixes

- Studio logos and text studios line up with the performers and tags under them.
- The feed no longer replaces Stash's cached settings and saved filters (Apollo cache warnings in the console), and logs the reason when posts can't load.

## [11.0.0] - 2026-12-15

The same changes as 10.4.0, released as a major version because the standalone app is gone.

### Highlights

- The standalone app is gone: the GIFs page is all of StashGifs
- Who's this? links each @handle read on screen to its profile, even when no performer matches yet
- Lite mode is a setting: Automatic, On or Off
- The seek bar is easier to grab and can be dragged

### Features

- The standalone app is gone: the GIFs page is all of StashGifs, and the "Use the standalone StashGifs app" setting is removed.
- Who's this? turns each @handle read on screen into a link to its profile (Reddit, OnlyFans and others) when StashNet knows the page, so a handle without a performer still links.
- Who's this? shows at least a 90% match when the face matches and the performer's name is read on screen.
- Lite mode is in Settings → Display: Automatic (slow devices and less-motion systems), On or Off. It's saved in each browser.
- Edit mode can change or clear a post's studio with Stash's studio picker.
- A Studio logo size slider in Display settings; square logos get a bigger square box.
- A suggested studio pops in as its logo, centred on the same line as the text.
- What's new says when a newer StashGifs is out.
- The seek bar has a bigger hit area and follows your finger or mouse while dragging; swiping up or down on it still moves the feed.

### Bug Fixes

- The views, O and rating buttons line their icons up with the other buttons; the edit pencil is the same size as the rest.
- Videos Stash has to convert stop using CPU when you're not watching them: only the post on screen streams, and a paused one picks up at the same second.
- Who's this? waits 20 seconds between automatic checks instead of asking StashNet every few seconds.
- A studio whose picture is a square photo shows its name instead of a tiny picture, and so does a logo that fails to load.
- Who's this? titles wrap instead of being cut off.
- Layout clean-up: tab labels are centred, tabs scroll at every width, icon buttons are one size and the settings footer stacks on phones.

## [10.3.2] - 2026-12-15

### Highlights

- Who's this? suggests one performer at a time, with links to the profiles shown on screen
- Studios show their logo instead of the name
- Favorites can be a feed tab, and a search stays as a tab you can go back to
- A shorter header on phones and tablets

### Features

- Who's this? shows one suggestion at a time. A No goes back to the video, and the next sure match comes up a few seconds later; Undo brings back the earlier ones.
- Who's this? links the performer's profiles written on screen, and a Cam chip marks cam recordings.
- Studios show their logo, at the same size for wide and square logos; studios without a logo keep their name.
- Favorites can be one of your two feed tabs.
- A visual search, More like this or Stash filter from search stays as a tab until the next one replaces it.
- Shorter header: on tablets the search folds into a magnifier, long tab names are cut short, and the open tab stays in view on phones.
- An available update shows as a dot on the settings button, with a link in Settings.
- Settings has a Report an issue link.

### Bug Fixes

- Phone tabs keep their names and scroll instead of shrinking.
- Undo in Who's this? works after a No.

## [10.3.1] - 2026-12-15

### Highlights

- Make a scene marker from a random clip with the new pin button
- Studio watermarks you don't have yet can be added to Stash with one click
- For you is always there while ML is on, even in a small library

### Features

- Pin button on random clips: pick a tag (your recent ones first) and the clip becomes a scene marker in Stash
- A watermark of a studio that isn't in your Stash yet is suggested too: clicking adds it from StashDB, with its links, and sets it
- Who's this?: a face whose account handle is written on screen counts as at least 90% sure, comes first and says @handle on screen
- For you is always a tab while ML is on; while StashNet is still indexing, and once its picks run out, it carries on with the Everything mix

## [10.3.0] - 2026-12-15

### Highlights

- Saved scene filters from Stash work as feeds, playing their scenes as clips
- The Feeds setting says how to add a feed when you have nothing saved yet

### Features

- Pick a saved scene filter in Settings → Filters & search → Feeds: its scenes play as random clips, in the filter's own order
- Each Stash filter in the Feeds list shows its type: markers, scenes or images
- With no saved searches or filters, the Feeds setting explains how to add one

## [10.2.3] - 2026-12-15

### Highlights

- For you shows once StashNet has indexed your content, so it always has something to learn from
- The docs explain how For you learns

### Features

- The For you tab appears after you build StashNet's visual search index; before that the feeds are your own and Everything
- New docs: how For you learns from your ratings, O's and what you watch, and why there may be no For you tab

## [10.2.2] - 2026-12-15

### Highlights

- For you is always the first tab while ML is on, and works from day one: until you've liked something it shows the same mix as Everything
- "Is this?" shows the text it read on screen, so you can see reading works (and copy it)
- Picking a performer from the search asks you to confirm first

### Features

- For you sits first and Everything last; Feeds picks up to two of your own in between
- The text read on screen shows under a suggestion and when no one is recognised, once per watermark, and can be selected and copied
- A performer picked from the search shows the same Is this view as an ML suggestion; No closes it

### Bug Fixes

- For you no longer shows "StashNet: nothing_liked" for new users, and other StashNet problems read in plain words
- A real suggestion finishes typing while the post is paused; only the guessing stops

## [10.2.1] - 2026-12-15

### Highlights

- "Is this?" has Let me check: the guess waits in a small photo card while the post plays on
- No one recognised? Click the ? to search for them, or add someone new
- Setting both feeds to None keeps just Everything again

### Features

- Let me check (M, or click outside the dialog) keeps the suggestion as a photo at the bottom left; click it or the circle to answer
- Yes and No in "Is this?" are your theme's buttons
- When no one is recognised, click the ? to pick a performer or type a new name; when everyone's already on the post it says so
- Typed guesses and tag suggestions stop mid-word while the post is paused
- The edit button is back in the post's buttons, and can be hidden in Settings → Display
- Take the tour from the What's new card

### Bug Fixes

- Choosing None for both feeds no longer fills them back in with For you and random filters
- No pointer cursor over the video, like Stash's own player

## [10.2.0] - 2026-12-15

### Highlights

- A short, optional tour shows you around: feeds, search, a post's buttons and every settings page
- For you mix: choose how much is your taste, not seen lately, or a surprise
- Simpler settings: grouped, one switch per row, and they fit small screens
- Looks right in more themes, including glassy ones like Refract

### Features

- The first time you open the GIFs page it asks "Take a quick tour?". The tour points at each part of the page, walks through every settings page (and follows you if you jump ahead), and ends with a thank-you. Take it again any time from the bottom of Settings
- For you mix (Settings → ML): pick Familiar, Balanced or Explore, or set it yourself, with a bar that shows the whole mix
- "New to you" is now Not seen lately: posts you've never watched first, then the ones you haven't watched in the longest time, so it never runs dry
- With no feeds chosen yet, the two tabs fill with For you and your Stash filters, picked at random
- Choose how the page opens: full screen, with Stash's menu, or as you left it
- Editing a post: the + after the tags, the performer circle or E opens the editor; each search box takes the place of its row, and a click outside closes it. The pen button is gone
- ML settings stay visible and grey out while ML is off, in groups: ML, Performers, Tags and studios, Adding and Search
- With Suggest performers on Automatically, ML types out guesses next to the circle; When I ask shows a still "Who's this?"
- The Feeds setting explains My searches (every type, mixed) and Stash filters (markers or images, with Stash's own criteria and order)
- A note in Display: StashGifs follows your theme, so report anything that looks off
- A StashGifs docs site, linked from the README

### Bug Fixes

- Theme colours come from whichever Stash element carries them, so translucent and gradient themes get the right accent and panels
- Hover cards are your theme's own card, with no second frame behind them
- Settings fields look like fields, controls line up on the right, and switches stay beside their text on narrow screens

## [10.1.0] - 2026-12-15

### Highlights

- New settings: start with sound, open full screen, and set the studio from a watermark automatically
- A What's new card after updates, and performers linked to StashDB show a check
- Cleaner look: one style for menus and fields, all icons from Font Awesome, and your theme's colors and corners

### Features

- Start with sound (Settings → Playback): posts play with sound when the page opens, and fall back to muted if the browser blocks it
- Open full screen (Settings → Display → Page, on by default): the page opens without Stash's menu around it; the button and the , key still switch it
- Set the studio automatically: when a post has no studio and its watermark names one, it's set without asking
- A studio or suggested tag you add flashes briefly; a performer added from "Is this?" drops into place with a glow
- Performers linked to StashDB show a small check on their photo
- After an update, a gift button in the top bar shows the new version's highlights, with a link to the release
- The settings window shows the running StashGifs version
- Everything is always the last tab, and you pick up to two feeds before it. Filtering switches to Everything; removing the last filter goes back to the feed you were on
- Hovering a performer or studio shows Stash's own card, like tags
- The visual search, saved filter and More like this tab shows just its name
- Typed performer guesses are calmer and end with a "?"
- Extra performers show "N more", like tags, and the settings button is a gear

### Bug Fixes

- Follows your theme's corner radius and colors more faithfully, including yellow and orange accents and square themes
- The filter chips, Save button and search box share one style; the rating picker and menus share one panel look
- No lighter strip behind the buttons on a post
- The volume panel no longer stays open after clicking the sound button
- A performer added from "Is this?" lands exactly in the circle instead of jumping
- Keyboard focus shows an outline on the top bar, tabs and the "Is this?" card

## [10.0.0] - 2026-12-15

### Highlights

- GIFs is now a page inside Stash, with filters in the search box. The standalone app is still a setting away
- "Is this?" suggests performers from faces and names on screen, and suggested tags type themselves out
- For you learns from what you watch, and performers get rating rings

### Features

- The GIFs page inside Stash is now the default: Stash's menu has one GIFs item, and it opens the feed as a page inside Stash, with Stash's own menu, login, colours and data. No switch to turn on any more
- Want the original app back? Turn on "Use the standalone StashGifs app" in Stash → Settings → Plugins → StashGifs, and the GIFs item opens it in its own tab. Both share their settings. The separate second GIFs button is gone
- Filters live in the search box: tags, performers, studios, saved searches and Stash saved filters, with the best matches first. Save the current search with one click, and search marker titles
- The page opens on the feed you used last, and Back brings you to the same place
- For you learns from what you watch: skipped posts count against their tags and performers, posts you watch through count for them
- ML performer suggestions ("Is this?") on the GIFs page, with StashNet: a card asks whether a face is a known performer, Yes adds them, and their photo drops into place. It also reads names written on screen, leaves out genders you hide, and follows one Match confidence setting
- Suggested tags and studio while playing: StashNet's suggestions type themselves out at the end of the tag line, and one click adds them. A studio named in a watermark is offered next to the studio
- Performer rating rings replace the tier wreaths: a ring around the photo fills with the rating, so 7s and 8s look clearly different, and a 10 gets the colour ring
- An empty circle after the performers asks "Who's this?" with ML on, or adds a performer with ML off. Its text can be turned off
- A + after the tags opens the tag and performer editor, which now matches the search bar
- Tags stop at 8 with an "N more" button; volume slider on the sound button; Stash's own keyboard shortcuts; 1–9 and 0 rate the post
- More like this has a new wand icon, and heavy effects switch off by themselves on weak devices

### Bug Fixes

- Stash saved filters keep their own sort order; filters sorted Random shuffle anew on every visit instead of repeating the same order
- Typing in the search box no longer pauses the post, and closing "Is this?" by clicking the video no longer pauses it again
- Edits on a post are kept when you come back to the feed

## [9.6.0] - 2026-12-14

### Features

- GIFs page inside Stash: Stash saved filters chosen in Feeds show as tabs, with the filter's own sort

### Bug Fixes

- GIFs page inside Stash: opening the page while Stash's saved filters are still loading shows the loading spinner instead of an error page

## [9.5.1] - 2026-12-14

### Features

- GIFs page inside Stash: a pencil button (or E) edits a post's tags and performers with Stash's own pickers
- GIFs page inside Stash: the HD quality cap is shared with the app's max resolution, so scenes taller than the cap play at that resolution

### Bug Fixes

- Leaving File types blank now shows every image, the same as typing "all", instead of falling back to the default list
- StashGifs no longer runs a background count over every image path, which took about 30 seconds on very large libraries and slowed Stash down meanwhile
- Feeds on very large libraries load instead of giving up: StashGifs now waits up to 5 minutes for Stash, instead of 30 seconds

## [9.5.0] - 2026-12-14

### Features

- File types can be set to "all": every image shows, and the Images feed skips the file type check entirely, which makes it much faster on big libraries. Works in the app and in the GIFs page inside Stash

## [9.4.0] - 2026-12-14

### Features

- Mix setting: choose how many markers, shorts, random clips, scene previews and images each page brings (fewer, normal, more or lots). Each kind is spread evenly through the page, and the setting is shared by the app and the GIFs page inside Stash
- For you follows the Mix setting too

### Bug Fixes

- Saved filters with a Folder criterion work: the folder was ignored, so the Images feed searched the whole library and never loaded on a large one
- Saved filters keep tags, studios and folders they exclude
- On the GIFs page inside Stash, "Some seconds" auto-scroll no longer cuts videos off: like the app, it moves on at the end of a loop once at least that many seconds have played, and it starts as your saved settings say

## [9.3.0] - 2026-12-14

### Features

- GIFs page inside Stash (beta): turn on "GIFs page inside Stash" in Stash → Settings → Plugins → StashGifs to get a GIFs item in Stash's menu. It shows the feed as a page inside Stash, with Stash's own menu, login and data, and shares its settings with the full StashGifs app, which stays available
- Feeds load faster, especially with images: each page no longer recounts everything, and the image file type filter is skipped when it wouldn't change anything

## [9.2.0] - 2026-12-14

### Features

- Automatic performer ID checks start after half a second of playback instead of 2.5 seconds

### Bug Fixes

- The gallery picker in Settings searches Stash as you type instead of loading every gallery first, so it works on big libraries
- The Settings footer no longer links to Buy me a coffee

## [9.1.0] - 2026-12-14

### Features

- Search, For you and More like this no longer stop after 600 results: they load 100 at a time as you scroll, and the first posts show sooner (needs StashNet 0.21 or later; with an older StashNet they stop after 100)
- For you keeps part of each page for posts you've never watched, here or in Stash (Settings → ML → For you: never watched, default 20%)
- For you counts scenes you played in Stash as watched
- When a new StashGifs is out, the Settings button gets a dot, and Settings has an Update button that updates StashGifs through Stash and reloads

### Bug Fixes

- The end of the feed no longer links to Buy me a coffee

## [9.0.0] - 2026-12-13

### Features

- For you learns while you watch: finishing or rewatching a post counts as liking it, skipping in the first seconds as not, and the feed follows along with more like what you finished
- For you mixes in random posts so it can find new things you like (Settings → ML → For you: new things, default 20%)
- Feed tabs: pick up to three feeds in Settings → Filters & search → Feeds (For you, Everything, your saved searches or Stash filters); the first opens at start. This replaces Default filter, which carries over
- A new header: one compact see-through bar with the logo, the feed tabs, the search and settings; with ML on, the search bar says Search anything
- Fewer repeats in every feed: a performer you just saw waits a few posts before showing again, and For you also mixes in posts from further down its list
- For you puts posts you've seen before last
- Searching while on For you switches to the normal feed with that search

### Bug Fixes

- StashGifs checks the StashNet plugin API version and offers the update when StashNet is too old

## [8.2.0] - 2026-12-13

### Features

- Suggested tags show up next to a post's tags while it plays (Settings → ML → Suggest tags while playing), marked with a #; click one to add it
- Adding or removing a tag shows right away and saves in the background
- Tag search puts exact matches first and shows more results
- New ML options to rely on the suggestions alone: hide the search when adding a tag or performer, and leave tags, performers, studios or saved filters out of the search bar
- Hover hints explain what StashNet is doing on the suggesting tag and the performer chip; the word StashNet links to its page

### Bug Fixes

- Tag and performer lists stay within 40% of the screen and scroll
- Suggestions also start for a post that fills most of the screen
- The animated placeholder tag goes away once suggested tags are shown, and hover hints stay inside the post

## [8.1.0] - 2026-12-12

### Features

- Works with StashNet 0.15.0 and its new playground; an older StashNet is offered the update in Settings → ML

## [8.0.0] - 2026-12-12

### Features

- Setting up the ML features is easier to follow: Settings → ML names StashNet before you turn anything on and links to the setup guide
- The status says which feature has a problem and which one still works
- The first check after installing Immich ML waits while it downloads its models, and says so
- The StashNet address shown under Add performer is now a link

### Bug Fixes

- The first check no longer says "Stash can't run the StashNet plugin" while Immich ML is still loading
- A missing search index or a model that doesn't run is now shown as a problem (needs StashNet 0.13.1 or later)

## [7.38.1] - 2026-12-12

### Bug Fixes

- Settings → ML shows one StashNet status in place of three: a check mark when all is good, a warning icon that opens StashNet's page, or a short message saying what's broken. Warnings no longer read as failures
- Building the face gallery and search index moved to StashNet's page (Settings → Tools → StashNet). The full status needs StashNet 0.13.0; with an older one, the line offers to update it

## [7.38.0] - 2026-12-11

### Features

- The AI settings section is now called ML (machine learning), like StashNet

### Bug Fixes

- The automatic face pop-up uses the same score as the Add performer dialog, so it keeps to your pop-up confidence setting

## [7.37.0] - 2026-12-11

### Features

- Default filter setting (Filters & search): pick a saved search or Stash filter for the feed to open with. Tapping the logo goes back to it
- The Saved row in search shows Favorites and three of your saved searches and Stash filters, picked at random. "See all" opens the full list, sorted by name with a filter box, where you can also delete saved searches
- Typing in search finds your saved searches as well as Stash filters, recently used first
- With Visual search on, suggested keywords and performers are two from what you like and one at random, so it isn't only your favourites
- ✨ For you (needs StashNet 0.10.0 and Visual search): a feed of posts that look like the ones you rated highly or gave an O, leaving those out. Tap again for a new mix
- On desktop the search panel lines up with the search box
- While a clip loads you see its frame and a spinner instead of a black screen
- With StashNet 0.10.0, visual search and "more like this" look at frames across each marker and clip, so they find what happens after its first moment

### Bug Fixes

- Scrolling back to a clip shows it again instead of a black screen

## [7.36.0] - 2026-12-10

### Features

- Settings are tidier: five sections (AI, Content, Playback, Filters & search, Display), and each page fits on a phone screen
- Display: what shows on posts, performer extras and performer genders are now rows of chips you tap on or off
- Options appear under their setting only when it's on (play markers to the scene end, random clip length, auto-scroll timing)
- The short video cutoff is its own setting, since it also decides what counts for Random and Scene previews
- A StashNet problem shows once at the top of AI settings, with the button to fix it
- Version and links moved to a footer in settings
- Search is tidier: one Saved row (Favorites, your saved searches with a bookmark and a ×, and Stash saved filters) and one Suggested row of tag and performer chips, with compact result lists. Every filter you pick shows as a pill you can remove, changing filters always jumps to the top, and Save only shows when there is something it can save
- Suggested in search shows three tags, then three performers. With Visual search on, they are replaced by ✨ keywords and performers picked from what you like (your highly rated and O-counted scenes, and your Stash favourites); tap one to search by picture
- Keyboard shortcuts are listed in settings, under Shortcuts. Press ? to open them; the keyboard button in the header is gone
- Suggested tags now show in the Add tag search list, opening upward like search results, with "Suggesting tags" and the AI glow while they load. Typing replaces them with search results in the same spot; clearing the field brings them back
- Suggested tags work on clips and images too, not only scenes and markers
- Suggested tags are more accurate: they come from the closest clips and markers, the closest counting most, and only tags shared by at least 25% of them are shown

### Bug Fixes

- Picking a filter, saved filter or saved search in the search bar lets go of the search box, so number keys rate the post and the phone keyboard closes
- A saved filter shows as a pill like every other filter, instead of as text in the search box, and clicking the search box no longer quietly drops it
- The Add tag box keeps its size while suggestions load, so the search field no longer jumps up

## [7.35.0] - 2026-12-10

### Features

- Suggested tags: "Add tag" on a video post suggests tags from posts that look like what's on screen, the likeliest first with their share. Click one to add it (needs Visual search; StashNet 0.9.0 to use the frame on screen, older versions suggest from the post's saved picture and say to update)
- Add performer, Add tag and Create marker all open in the same spot, just above the performers, instead of floating next to their buttons
- Click or tap the black bars around a portrait video to pause or play it, like clicking the video
- Settings have a sidebar with sections and a search box, one tidy row per setting, and fewer, merged options with an Advanced section. Seven rarely-changed settings are gone and use their usual values
- The AI settings come first, marked with the sparkles icon
- The automatic pop-up % setting shows its range, default and a suggested value
- Theme colour pickers only show when Custom colours is picked

### Bug Fixes

- After a search, or after picking a suggestion, number keys rate the post again instead of typing into the search bar
- Nothing plays or auto-scrolls while settings is open, and the feed resumes when you close it
- The page loads without flashing: placeholders are black like the posts, and videos fade in on their first frame
- "AI Search" is called "Visual search", like in StashNet
- The StashNet buttons in settings line up with the other settings fields

## [7.34.0] - 2026-12-10

### Features

- AI Search (needs StashNet 0.8.0 and its search index): type what you're looking for, like "red dress" or "beach", and pick "Find …" in the search bar to see the posts that look most like it. Scenes start at the matching moment
- "More like this": the sparkles button on each post shows posts that look similar
- Turn AI Search on in Settings, where you can also build and update the search index

### Bug Fixes

- Fonts load from Stash instead of Google, so text no longer changes font while the page loads, and nothing is fetched from outside your server
- The loading placeholders are the same size as the posts that replace them
- Starting a search keeps your current feed on screen until the results are ready

## [7.33.0] - 2026-12-10

### Features

- The comparison panel asks "Is this …?" with Yes, No and Maybe buttons (also Y / N / M). Yes adds the performer, No rules them out for this post and shows the next suggestion, Maybe closes and keeps playing
- Browse more pictures of each suggested performer: their Stash profile picture, images and scene screenshots they're tagged in, and their StashDB/FansDB photos. Use the ‹ › arrows, swipe, the scroll wheel or ← →
- Each suggestion shows the face it was matched on. On the "Is this" side you can browse that face, the other faces found in the frame, and the whole frame (arrows, swipe, or , and .)
- Links to the performer on Stash, StashDB or FansDB sit as site icons on the picture, with a "New" label for people not in your Stash yet
- Buttons answer every press: a soft ripple from where you pressed, and a short haptic tick on phones. Keyboard shortcuts show the same press on the button they stand for
- Yes, picking a suggestion and adding a tag close the dialog straight away and show "Adding …" until Stash confirms
- AI Performer Suggestions has its own box in Settings

### Bug Fixes

- The StashNet status in Settings could show as an empty box; it now always says what's going on

## [7.32.0] - 2026-12-10

### Features

- AI performer suggestions: tap the ? chip on any post and StashGifs reads the faces in the frame on screen and suggests who it is, from your own Stash and from StashDB and FansDB. It needs the StashNet plugin and Immich's machine-learning container. Turn it on in Settings, which checks your setup and can install, turn on or update StashNet for you
- A large comparison panel shows the face from the post next to each suggestion, with a colour-coded match score and links to the performer in Stash, StashDB or FansDB. Picking someone not yet in your Stash creates them with their StashDB/FansDB IDs
- Find Faces Automatically (Settings): while a post plays, StashGifs keeps checking it, and when it recognises someone new it pauses the post and opens the suggestions. "Automatic Pop-Up From (%)" sets how sure it must be (default 40%). The ? chip glows while auto mode is on
- The ? chip now appears on every post, including posts that already have performers
- Simpler add dialogs for performers, tags and markers: no Cancel / Add buttons (pick a result or press Enter; Escape or a click outside cancels), the top three results only, and performer search shows pictures, aliases and Stash / StashDB / FansDB links
- Dialogs near the bottom of the screen open upward, with the best match right above the search box

### Bug Fixes

- The feed no longer scrolls, and reels no longer auto-advance, while a dialog is open on a post
- A performer can no longer be added to the same post twice
- Reopening AI suggestions checks the current frame again instead of showing the earlier result

## [7.31.0] - 2026-12-06

### Features

- New "Unrated only" filter (Settings → Filters) shows only content without a rating across markers, images, Shorts, Random and Scene Previews. Markers go by their scene's rating. It works with searches and saved filters, and stays on between sessions

## [7.30.0] - 2026-12-06

### Features

- New slashdir theme preset
- Theme presets now style everything: text, borders, icons, buttons and the font, not just the background and accent. Switching presets restyles the page straight away, no reload needed
- Shorts, Random and Scene Previews share one video length cutoff (Settings → Shorts → Options, default 120 seconds). Shorts play videos below it, Random and Scene Previews use scenes at or above it, so the same video no longer turns up in two places. This replaces Random's "Long scenes only" switch
- A slimmer video progress bar: a thin line while you watch that grows when you hover or drag it, with the same easy-to-grab area as before

## [7.29.0] - 2026-12-04

### Features

- Auto-Scroll can now wait a minimum time on each post (Settings → Auto-Scroll → Minimum time). Short clips loop whole until the time is up, longer clips play to the end, and images stay up for the full time

## [7.28.0] - 2026-11-16

### Features

- On phones, your first swipe slides the browser's address bar and toolbar away so posts fill the screen (Settings → Hide Browser Bars, on by default)

## [7.27.0] - 2026-11-16

### Features

- Keyboard shortcuts: K play/pause, M mute, F favorite, O o-count and B bookmark, alongside the arrow and rating keys
- A keyboard button in the header (desktop) and the ? key show every shortcut

### Bug Fixes

- Swiping on mobile no longer gets stuck between two posts
- Rotating your phone keeps you on the same post, lined up with the screen

## [7.23.2] - 2026-10-23

### Features

- A shorter "What's new" that shows only the latest release, with a link to all releases

## [7.23.0] - 2026-10-23

### Features

- Faster loading and smoother scrolling
- Resume a video where you left off when scrolling back to it

## [7.22.0] - 2026-10-22

### Bug Fixes

- Prevent rating star tap from also triggering o-count on mobile

### Features

- Add browser back/forward navigation for feed filters

## [7.21.0] - 2026-10-14

### Bug Fixes

- Set nav button url via href property instead of innerHTML

### Features

- Add settings to hide performer chips by gender
- Group post settings into collapsible sub-sections

## [7.20.1] - 2026-10-08

### Bug Fixes

- Stop recency bias hiding saved filter results and cross-type seen id collisions
- Convert saved filter criteria to API input shapes so saved image filters stop failing

## [7.20.0] - 2026-10-08

### Features

- Rate the current post with digit hotkeys
- Make the what's new dialog a lighter, friendlier floating card
- Centre the what's new card and list the previous five releases
- Streamline the what's new card layout and drop emojis

## [7.19.0] - 2026-10-08

### Features

- Show a what's new dialog once after updating to a newer version

## [7.18.1] - 2026-10-08

### Bug Fixes

- Apply saved image filters as authoritative instead of overriding their criteria

## [7.18.0] - 2026-10-05

### Features

- Add saved image filters alongside saved marker filters

## [7.17.1] - 2026-08-30

### Bug Fixes

- Avoid nested template literal in capStreamUrl

## [7.17.0] - 2026-08-30

### Bug Fixes

- Use preview clip duration for non-HD marker seek bar
- Swallow trackpad momentum so one flick advances one reel card
- Stop chrome offering login autofill on the feed search input

### Features

- Add a maximum playback resolution setting

## [7.16.0] - 2026-08-25

### Features

- Add settings to hide the rating button and set random-scene snippet duration

## [7.15.1] - 2026-08-13

### Bug Fixes

- Resolve outstanding sonarqube findings

## [7.15.0] - 2026-08-13

### Bug Fixes

- Overwrite existing saved search when name matches instead of duplicating

### Features

- Add a created-within date filter (this week/month/year) across all content types

## [7.14.1] - 2026-08-10

### Bug Fixes

- Use scene preview clip instead of full stream for scene-preview posts

## [7.14.0] - 2026-08-10

### Bug Fixes

- Put the score inside the overlay's tier badge, not the photo again
- Render the "Perfect" word label in the rainbow gradient too
- Shrink the score sash and anchor portrait crop to the top
- Center the score text in the sash
- Derive sash position from its own pivot instead of eyeballed offsets
- Drop letter-spacing on the sash to fix single-digit centering
- Resolve sonarqube code smell issues
- Use crypto.getRandomValues for scene-preview marker nonce

### Features

- Redesign performer hover overlay rating with medallion + color ramp
- Add rainbow tier for perfect 10/10 and fix rainbow rendering
- Replace the overlay rating row with a diagonal score sash
- Make hover card rating effects always-on, drop redundant text row
- Add scene previews as a feed content type

## [7.13.1] - 2026-08-05

### Features

- Add tier embellishment to performer hover overlay portrait

## [7.13.0] - 2026-08-05

### Features

- Give bronze and silver tiers their own laurel leaves

## [7.12.4] - 2026-08-05

### Bug Fixes

- Remove inner hairline ring from platinum and diamond badges

## [7.12.3] - 2026-08-05

### Bug Fixes

- Preserve performer rating100 when normalizing image posts

## [7.12.2] - 2026-08-05

### Bug Fixes

- Tighten performer tier badge rating thresholds

## [7.12.1] - 2026-08-05

### Bug Fixes

- Fetch rating100 for image post performers
- Respect rating system config in performer hover rating display

## [7.12.0] - 2026-08-05

### Features

- Add optional laurel-wreath tier badge on performer avatars

## [7.11.0] - 2026-08-05

### Features

- Add configurable performer chip limit with portrait-only overflow

## [7.10.8] - 2026-07-24

### Bug Fixes

- Anchor progress bar to post container instead of player

## [7.10.7] - 2026-07-24

### Bug Fixes

- Anchor video progress bar to player container instead of header

## [7.10.6] - 2026-07-16

### Bug Fixes

- Use alias_list for performer aliases so FindPerformers validates
- Keep header above open search overlay so settings button stays clickable

## [7.10.5] - 2026-07-11

### Bug Fixes

- Rank performer search by alias match so exact alias hits surface first

## [7.10.4] - 2026-07-04

### Bug Fixes

- Register trackWatchHistoryToggle in collectFormInputs so it persists

## [7.10.3] - 2026-07-04

### Bug Fixes

- Show end-of-feed card on empty search results instead of error text

## [7.10.2] - 2026-07-03

### Features

- Add Watch History toggle to disable Stash play-count reporting

## [7.10.1] - 2026-07-02

### Bug Fixes

- Refresh tag depth on feed reload and normalize saved filter performers

## [7.10.0] - 2026-07-02

### Features

- Filter tags and excludes fully server-side to fix pagination
- Group tag-matching toggles under Filters with priority guidance

## [7.9.1] - 2026-07-01

### Bug Fixes

- Honor include sub-hierarchy for markers, scenes, and images

## [7.9.0] - 2026-06-30

### Features

- Show an end-of-feed card with search hint and feedback links
- Save and restore filter chip sets as named saved searches

## [7.8.3] - 2026-06-30

### Bug Fixes

- Route multi-tag filters to their source and AND server-side so they scale

## [7.8.2] - 2026-06-30

### Bug Fixes

- Match a mix of marker/scene/performer tags instead of returning nothing

## [7.8.1] - 2026-06-30

### Bug Fixes

- Match performer/scene tags across all feed paths and fix synthetic marker tags

## [7.8.0] - 2026-06-29

### Features

- Make tag display limit a user setting (default 10)

## [7.7.0] - 2026-06-29

### Features

- Accent tag hash, collapse overflow tags, reel footer gradient

## [7.6.1] - 2026-06-29

### Bug Fixes

- Reduce tag chip height and gap in post footer
- Correct keyCache collision in _stableStringify causing OR-query deduplication

## [7.6.0] - 2026-06-29

### Bug Fixes

- Extract nested ternary in console.error intercept (SonarQube S3358)

### Features

- Extend tag filtering to include scene and performer tags

## [7.5.2] - 2026-06-28

### Bug Fixes

- Suppress VHS worker postMessage port error and abort in-flight segment fetches before dispose
- Add birthdate to image performer mapping and suppress Apollo port errors

## [7.5.1] - 2026-06-28

### Bug Fixes

- Show production age with * indicator and current age as fallback in performer chip

### Features

- Show performer and scene tags on posts with separate display toggles

## [7.5.0] - 2026-06-28

### Features

- Filter markers by scene tags when searching by tag

## [7.4.0] - 2026-06-27

### Features

- Add bookmark button and marker title click-to-filter

## [7.3.0] - 2026-06-27

### Features

- Show marker title instead of tags when marker title search is enabled

## [7.2.3] - 2026-06-26

### Bug Fixes

- Live-apply settings changes without requiring a page refresh
- Skip play count increment for scene markers

## [7.2.0] - 2026-06-26

### Features

- Redesign settings into 3 tabs (Feed / Appearance / Discovery)
- Move Filters to its own settings tab
- Group HD Video and behavior toggles in a Behavior box on Feed tab

## [7.1.7] - 2026-06-21

### Bug Fixes

- Resolve SonarQube code smells in FeedContainer and baseUrl
- Correct video start position for non-HD and short-form content

## [7.1.6] - 2026-06-15

### Bug Fixes

- Bust plugin asset cache on every build
- Stop the feed looping the first markers of an exhausted content type
- Reliable reel scrolling and feed loading

## [7.1.5] - 2026-06-13

### Bug Fixes

- Move Marker Title Search into the Layout section

## [7.1.4] - 2026-06-13

### Bug Fixes

- Keep image lazy-load observers alive across append loads

## [7.1.3] - 2026-06-13

### Bug Fixes

- Support Stash instances served under a base URL path prefix

## [7.1.2] - 2026-06-12

### Bug Fixes

- Prefetch next reel batch several cards before the end

## [7.1.1] - 2026-06-12

### Bug Fixes

- Keep reel scroll position stable when cleaning up distant posts

## [7.1.0] - 2026-06-11

### Features

- Add marker title search to the feed search bar

## [7.0.0] - 2026-06-03

### Bug Fixes

- Prevent tag/performer popups from being hidden under next post card
- Fire reel auto-advance on clipped marker loops
- Stop reel snapping back on fast wheel flick
- Repair four review findings from opus audit
- Resolve 4 SonarQube violations (new_violations gate)
- Keep reel progress bar updating after scrolling back to a card
- Mute audio only from the global mute setting
- Stop reel swipe ghost-click from pausing the next card on mobile
- Autoplay reel cards that finish loading after a fast scroll

### Features

- Replace NativeVideoPlayer with video.js engine for codec/HLS support
- Add draggable accent progress bar to video posts

## [6.7.1] - 2026-05-31

### Bug Fixes

- Hide stale error banner when new load starts or content renders
- Resolve SonarQube violations from refactor
- Resolve 8 Opus-reviewed correctness issues
- Resolve 8 state/memory/cleanup issues from second Opus review
- Resolve memory leaks, race conditions, and stale state from Opus audit
- Replace negated condition with early-break in performer cache eviction

## [6.7.0] - 2026-05-30

### Bug Fixes

- Disable pinch-to-zoom on mobile
- Block pinch-to-zoom via touchmove in browsers that ignore user-scalable
- Constrain settings tabs to window width and scale to fit
- Flip add-tag and add-performer dialogs above anchor when below viewport
- Match rated/unrated star icon size and restore outline when unrated
- Use object-fit contain in reel mode to prevent media clipping
- Pass objectFit at construction time to prevent landscape media clipping in reel mode

### Features

- Hide discovery panel and button on mobile
- Add auto-hide search bar setting, default enabled

## [6.6.0] - 2026-05-28

### Bug Fixes

- Optimize discovery panel and clean up button-group UI
- Move add-tag to header chip, soften hover dismissal
- Restore gold rating stars and amp up discovery jiggle

### Features

- Add reel auto-scroll with per-loop advance
- Auto-advance image posts after 5s dwell in reel autoscroll

## [6.5.0] - 2026-05-27

### Bug Fixes

- Detect locally-existing scenes regardless of stash_id endpoint

### Features

- Add scene title display option to layout settings
- Add Whisparr integration to discovery panel

## [6.4.0] - 2026-05-22

### Bug Fixes

- Lower view threshold to half-clip or 3 seconds, whichever is smaller
- Resolve all SonarQube reported issues
- Eliminate boolean selector param in applyReelHeaderStyles (S2301)
- Resolve all SonarQube cognitive complexity and void operator issues
- Resolve SonarQube issues in discovery feature

### Features

- Add performer placeholder and search dialog for posts with no performers
- Add view count badge with eye icon to scene and image feeds
- Add StashDB discovery panel sidebar
- Show play in stash link on discovery cards when scene is locally available
- Add rate limiter to StashBox discovery requests
- Improve discovery panel UX and StashDB request efficiency
- Per-slot discovery card updates with random slot selection
- Add trending sort option to discovery panel scene order

## [6.3.1] - 2026-05-19

### Bug Fixes

- Change studio filter to OR (INCLUDES) and show "or" separators between studio chips
- Enforce AND for multi-performer filter and natural-language pill layout
- Improve Random settings UX and toggle accent color

## [6.3.0] - 2026-05-19

### Features

- Restrict marker video playback and seek bar to marker duration
- Extend include subtags toggle to also traverse child studio hierarchy

## [6.2.0] - 2026-05-18

### Bug Fixes

- Random mode no longer exhausts when filter matches few scenes
- Resolve random mode pagination and deduplication issues
- Logo click now removes active filter chips from the DOM

### Features

- Add setting to include scenes with markers in random mode
- Generate multiple synthetic markers per scene for small random pools

## [6.1.7] - 2026-05-18

### Bug Fixes

- Studio chip click filters feed instead of navigating to studio page

## [6.1.6] - 2026-05-18

### Bug Fixes

- Remove studio chip style duplication and unnecessary assertion

### Features

- Add studio chips with hover overlay to feed cards

## [6.1.1] - 2026-05-18

### Bug Fixes

- Clear favoriteTagPromise on failure so retries work

## [5.1.0] - 2025-11-18

### Bug Fixes

- Disable random page selection when applying saved filters; only randomize in discovery mode (no query/tags/savedFilterId)
- Header apply now preserves selected saved filter; restore randomization with filters by counting with merged criteria
- Ensure saved filter criteria takes precedence; prevent manual tags/query from overwriting saved filter; add debug logging
- Correctly parse saved filter tags value.items into numeric IDs for scene_marker_filter
- Remove availablePackages wrapper, use direct array format
- Ensure stashgifs.mjs is properly included, add icon files, remove old stash-tv files

### Features

- Show selected tags and saved filters as chips in header search; allow removing chips to re-apply filters; unify saved filter selection behavior
- Enable multi-select tags without closing suggestions; prevent duplicate tag chips in header and filter sheet
- Show primary tag as badge on video card (fallback to first tag)
- Display marker tags as chips next to performers in footer
- Show tags and saved filters on search bar focus; update API to support empty tag search
- Filter tag suggestions to only show tags that have scene markers


