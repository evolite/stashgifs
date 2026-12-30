# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [11.26.4] - 2026-12-30

### Bug Fixes

- TV browsers keep sound by reusing video players on every device; the top bar hides without :has and lets go of focus

## [11.26.3] - 2026-12-28

### Bug Fixes

- Offer one empty feed slot at a time instead of two Add feed buttons
- Keep post info and progress above the phone search bar when it hides on scroll

## [11.26.1] - 2026-12-28

### Bug Fixes

- Accept *.ext file types, add fuzz tests for queries and settings
- Keep the tour on an existing step when the layout changes

## [11.26.0] - 2026-12-28

### Bug Fixes

- Ask StashNet only when it is installed and on, so Stash logs no errors without it
- Drop focus from the top bar when arrows move the feed, so it can hide on a TV remote
- Update the copied StashNet client with its new message

### Features

- Double-click a post to favorite it; the heart now shows in lite mode

## [11.25.0] - 2026-12-22

### Bug Fixes

- Place the phone reel by CSS around Stash's nav so rotating can't leave it misplaced

### Features

- Option to hide the phone search bar while scrolling

## [11.24.0] - 2026-12-21

### Bug Fixes

- Android keeps sound by reusing unlocked video players; readable sound message; scenes held apart from the start of a session

## [11.23.0] - 2026-12-21

### Features

- Add performers and tags automatically above a confidence setting
- Tell the user when the browser turns sound off, and log why

## [11.22.0] - 2026-12-21

### Features

- Feeds loop when they end; keep scenes and performers apart by an adaptive gap

## [11.21.0] - 2026-12-20

### Features

- Age on by default (forced on once) and a Verified check setting

## [11.20.0] - 2026-12-20

### Bug Fixes

- Who's this? zooms in on the faces it looked for, without a crop in the circle

### Features

- Scrape new performers from their stash-box, and an Organized post button (V)
- Who's this? marks the face it looked for when it finds no one
- Shuffle Stash filters in the feed instead of using their own sort (setting, on by default)

## [11.19.1] - 2026-12-19

### Bug Fixes

- The cover image no longer shows around a video with a different shape

## [11.19.0] - 2026-12-19

### Features

- A spinner while a video waits for data; fix: Who's this? card sits under the feed menu on phones, verified check stays bottom right

## [11.18.0] - 2026-12-19

### Features

- Fill screen on phones; fix: iPhone and iPad keep sound by reusing unlocked video players

## [11.17.0] - 2026-12-19

### Features

- Scroll speed, Default, Fast or Instant, replaces the Fast scrolling switch

## [11.16.0] - 2026-12-19

### Features

- One post per scroll is now how the feed scrolls, and Fast scrolling glides between posts in a tenth of a second

## [11.15.0] - 2026-12-19

### Bug Fixes

- Posts that stay paused, lists opening at their end, saved filters dropping conditions, previews counted as plays, untitled scenes

### Features

- Fast scrolling, a switch for one post per wheel or trackpad scroll, even mid-move

## [11.14.2] - 2026-12-18

### Bug Fixes

- Rating stars and the volume slider don't pop out on touch screens

## [11.14.1] - 2026-12-18

### Bug Fixes

- The desktop's post buttons, edit pen and UI size on phones

### Features

- A tour of its own that stays out of the full settings

## [11.14.0] - 2026-12-18

### Features

- Settings slide up from the bottom with the few that matter on a phone

## [11.13.0] - 2026-12-18

### Bug Fixes

- Edge to edge on iPhone, more room at the bottom
- No More button on the rail; swipe left or tap the names, title or +N for details
- The rail stays where it was without the More button

### Features

- A phone layout of its own, in its own files

## [11.12.0] - 2026-12-18

### Bug Fixes

- Automatic Who's this? looks at 2.5 s, then again at 5 and 9 s before giving up on a post
- A new performer gets their face from the frame again
- A performer made in Who's this? gets their face from the frame too

### Features

- Performer photos and empty faces sit on the theme's surface, never on the video
- The ? after the faces opens the performer editor
- The ? in Who's this? with no match opens the performer editor

## [11.11.0] - 2026-12-17

### Bug Fixes

- A StashNet that didn't answer once (updating, reloading) isn't shown as missing for 30 minutes
- Check again is a solid button, readable on dark themes

### Features

- Drift follows the auto-scroll setting instead of a 10-second rule
- Check again asks StashNet straight away, past the kept answer

## [11.10.0] - 2026-12-17

### Bug Fixes

- Watch history no longer saves a resume point, so the feed doesn't move where a scene resumes in Stash
- The kept-apart warning also says where the action goes: markers and images
- Auto-set studio says it fills in a missing studio or replaces a host, never a real studio
- Phones and tablets don't show Shortcuts, in the tabs, search or the tour
- Show the request line also when only visual search's Find is offered
- Centre the empty search message across the panel
- Put the request line on its own line
- Make the request line bigger
- Say plainly what the random clips marker option does
- Search by picture only still finds performers by name
- With StashNet search ready, the box just says Search anything
- Every drag move starts from the latest order
- Post buttons can be dragged down more than one place
- The steering panel's hint sits under its title instead of squeezing beside it
- UI size 0% hides the search bar too
- UI size keeps the buttons and post info beside portrait videos
- The status note finds Stash's loading indicator itself
- Hide the search idea while the Drifting chip shows
- Only auto-scroll drifts; the tour is one line per step
- Stop using Stash GraphQL fields Stash deprecated

### Features

- Shortcuts open from a keyboard button in the settings top bar, not the section list; the tour points to it
- The Display tab is called Interface, in settings, the tour and the docs
- StashNet settings come first: their groups top each section, and their rows top mixed groups
- A group with any StashNet setting comes first, so Search tops Filters & search
- Start in on phones is called Start (Mobile)
- Match confidence is a slider, with the suggested 40–60% marked under it
- The "Add performer" text always shows, and its switch is gone
- When nothing is found, offer a link to request it
- When a settings search finds nothing, offer a link to request it
- Split Suggest tags and studios into two switches
- The empty search box rotates suggested tag and performer names
- Search ideas change every 6 seconds and fade up into place (not in lite mode)
- Ideas swipe in from the side; with StashNet search ready, one says Search anything in ML colours
- The title shows on posts by default
- The studio shows on posts by default
- The O-count button shows on posts by default
- Set the new post defaults once for everyone
- The feed drifts: a post watched to the end puts two look-alikes next, and a quick skip takes out the look-alikes it brought
- Auto-scroll drifts: after a post watched to the end for 10 seconds, auto-scroll goes on to posts like it until you scroll yourself
- Drag the post buttons in Show on posts to change their order on posts
- A Drifting chip in the search bar while auto-scroll drifts; tap it to steer by the post's performers, tags, studio and kind, or stop; drift moves into its own page part
- UI size slider for the post buttons, post info and search bar
- UI size is saved in each browser
- Bigger stacked performer faces (64 px, 48 on phones)
- The steer panel links to the drift docs instead of a stop button
- The performer guesses start by typing Who's this?
- Interface comes before Filters & search; drift menu drops its footer
- Drop the More like this button
- Title and Studio on posts are off by default

## [11.8.0] - 2026-12-16

### Bug Fixes

- On phones the settings footer is one compact block, and the tour's welcome and thanks are cards, not full-screen sheets
- The post's button column sits 2rem higher, off the seek bar
- The button column ends 17% up the post, like TikTok's safe zone
- Posts that can't play are skipped instead of showing "This video can't be played here"
- Changing video quality only brings back skipped posts ahead of you, so the page doesn't shift
- The page goes edge to edge outside full screen
- The top bar's volume slider is horizontal beside the button, like Stash's player, so themes draw it right
- Clicking a top bar button (sound, auto-scroll) no longer keeps the bar from hiding; only keyboard focus and typing do
- A clicked top bar button goes back to off, not Stash's grey focus colour
- A clicked top bar button still shows hover while the mouse is on it
- The progress bar spans only the video, and seeking back no longer counts as finished
- Watch history explains times watched, time watched and where you stopped in plain words
- Tag suggestions work on markers and images: the post's own item no longer counts as a look-alike
- Automatic Who's this? guesses still type out on posts with three or more performers; the tour points to the pen and Who's this?
- Face pictures only for just-created performers, from unknown faces, one face each

### Features

- Tags get their own small hover card
- Edit button, O-count and view count are off by default; the tour lists them only when shown and says where to turn them on
- The studio is off on posts by default
- Make a marker is a Show on posts chip, off by default
- Open in Stash moves from the button column to a text link on the studio line
- Studio, view count and O-count are turned off once for everyone
- The bookmark button is back, off by default
- Open in Stash is back in the button column, with its own Show on posts chip (on by default)
- On desktop the buttons sit beside the video, and the info follows its edges
- The sound button moves to the top bar
- Opening a settings section closes the other open one
- The footer moves to a new About tab, Done goes, and Report an issue sits next to the search box
- Version, tour, StashNet, Discourse and Report an issue sit in the settings top bar; the About tab goes
- One pen before the tags edits everything; the Who's this? circle and the column's Edit button go
- The pen hides while editing; click outside to close the editor
- Performers show as a stack of up to three faces, then their names
- With ML on, a ? in the ML colours always ends the face stack and asks Who's this?
- With ML off, the face stack ends with a dotted ? that opens the editor
- A performer added without a picture gets their face from the frame (ML on)

## [11.7.0] - 2026-12-16

### Bug Fixes

- Rebuild the page from the committed parts

## [11.6.0] - 2026-12-16

### Bug Fixes

- The Who's this? popup is centred on phones (equal side margins)
- Studio and performer hover cards are Stash's popover size (240px), like its tag card
- Hover cards are 200px, and the studio logo fits its card
- Hover cards stay 200px with the name under the picture under Theme Switch's card snippets
- Who's this? is centred on phones under Rounded Yellow and Slashdir
- Video quality caps every scene post: Preview clips plays scenes at 480p, and a capped scene never falls back to the original file (#21)

### Features

- Open on phones setting, full screen by default

## [11.5.2] - 2026-12-16

### Bug Fixes

- Watch history records plays, play time and resume time in Stash again (lost with the standalone app), following Stash's Track activity and Minimum play percent
- Split Also match again: Display → Posts → Also show tags from (scene, performers) shows them; Excluded tags also checks (starts as before) decides what excludes hide
- The ML note puts "Settings that use it are marked StashNet" on its own line
- Watch history counts only seconds the video actually plays, not while it loads or stalls
- The rating number box is Stash's own, styled by the theme (no pill of ours)
- The rating number box gets Stash's own width (6rem) so it doesn't collapse to the spinner
- Hover cards are Stash's own size (whole studio logo, counts on one row); Also show tags from warns that scene and performer tags show on every marker and post
- "Also show tags from" only changes what's shown; excluded tags no longer start checking scene and performer tags when it's turned on, and its hint says so
- Watching a marker adds play time and resume time to its scene but not a play, so markers don't move scenes up in recently watched (as in 7.2.3)
- Shorter, plainer help for "Also show tags from"
- Watch history says what it records, with an info block for markers, images, pauses and Stash's own settings; docs and What's new match
- Posts found by picture search skip excluded tags on the marker's scene or performers only when Excluded tags also checks them
- "Also show tags from" warns that tags need to be kept apart by scene and performer
- The "Also show tags from" warning links to Stash Tag Cleaner
- Watch history's details fold open under "What counts"
- Excluded tags check the marker's scene tags by default, so excluding a scene's tag like VR hides its markers; the warning says tags need to be kept apart and links to Stash Tag Cleaner
- Shorter, clearer Watch history text
- Terser Watch history bullets; the switch stays level with its heading when a row has a fold
- Watch history says images aren't counted because Stash has no plays for them
- Advanced → Tags settings say what they add: scene tags on markers, performer tags on every post, and what excluding by them hides
- The tour's Advanced step says what the tag settings add
- The settings tour sums up what each section is for instead of listing its settings

## [11.5.1] - 2026-12-16

### Features

- Without StashNet, StashNet links and badges go to its Discourse thread; the Settings footer link says StashNet

## [11.5.0] - 2026-12-16

### Bug Fixes

- The search field inside the pill stays round and see-through under themes that restyle every text field
- No theme focus ring around the text fields inside the search pill and edit boxes; the box around them shows focus
- Performers are plain chips, not Stash tag badges, so themes don't box them

### Features

- Search chips read as a sentence again: with/and between performers, by/or before and between studios
- Shortcuts shows the rating keys for your Stash rating system; one shared reader of it
- Follow Stash's show studio as text, abbreviate counters, SFW mode, disable dropdown create and child tag/studio content

## [11.4.0] - 2026-12-16

### Bug Fixes

- Keep Settings in place, add Back, update step text
- Discourse link points at the StashGifs topic
- The decimal rating box matches the rating pop-up
- A one-line select box never grows past its slot
- Hover cards and other pop-ups placed in the page body sit above the edit boxes
- Title and studio boxes each take their own row
- While editing, the title and studio boxes stack in one column
- Stack title and studio boxes in a one-column grid while editing
- Ratings save the right value when another plugin (Stash Star Rater) replaces the stars in the rating panel
- Half stars in the rating panel work the Stash way: click a star for the whole value, click it again to take off a half
- Count badges take the theme's accent colour, read from Stash's own buttons, not Bootstrap's default badge blue
- The StashNet badge isn't underlined inside notes
- Every StashNet setting says why it's greyed out, also while StashNet is missing or still answering
- The General note says StashGifs uses machine learning
- Auto-scroll shows on under themes that force button backgrounds; the tour outlines only the caption

### Features

- Open on Everything by default for new users
- Video quality option HD is now Original
- Reset Video quality to Original once for existing users
- Remove the bookmark button; Heart shows locked on in Show on posts
- Fixed feed slots with ▾ menus, For you and All on the right, temporary feed in the search box
- The All tab is Feed; feed slots fit their name so every gap in the bar is the same
- Feeds are picked from the bar only; the tour explains ▾, + and the search chip
- Every step is a short lead line and a list of points with icons, bold names and keys
- Welcome step: StashGifs runs inside Stash now, still in development, where to report problems
- One opening step welcomes and asks; Take the tour starts there too
- One look for every select box; tag and performer boxes stay one line with +N more
- A one-line tag or performer box opens upwards with every value instead of a separate panel
- Edit the title in the same box style; hover cards are solid over the edit boxes
- ML section explains what ML is and what each feature is good for
- The rating panel opens on hover like the volume slider (click still pins it open)
- Post counts (views, O-count, rating) are Stash's own badge on the button's corner instead of a number underneath, so the rating panel lines up with the star; no badge for zero
- ML settings live in the tab they belong to, marked with an ML badge; the ML tab keeps the switch and what ML is
- Theme accent on hover for the post buttons, and a faint accent edge on the top bar, search box and frosted panels
- General tab first, with Machine Learning Features, Open, Lite mode and Watch history; the tour shows the ML badge
- Sound at start is Muted, With sound or As I left it
- Search shows is its own setting; Search only by what's in the picture (ML) skips the lookups
- StashNet, in the ML colours, marks the settings that use it instead of ML
- Each StashNet feature turns on once StashNet has what it needs, and says why when not; no main ML switch
- Your two feeds start empty as + Add feed instead of two random Stash filters
- Empty everyone's two feeds once, so they show + Add feed
- Links to StashNet tools in the footer, the General note and each reason; search box on the left
- Final pass: empty feeds, visual search, edit covers title and studio, sound and marker buttons, what clicking a tag does
- Leaving the tour any way (skip, no thanks, Done in Settings, clicking out) ends on the thanks card
- Show the tour once more to everyone, including people who saw the old one
- The studio sits on its own line above the post title (also while editing)
- Drop Search shows; Search only by what's in the picture covers it
- Also match warns that scene and performer tags count for every marker and post

## [11.3.1] - 2026-12-16

### Bug Fixes

- With Stash Star Rater, its rating number is hidden in the rating panel like Stash's own, so the stars don't shift under the pointer while you pick
- Edit mode closes on a click anywhere outside its fields, also beside them on the same row
- Your feeds is first in Content, with a shorter hint; the footer drops "Saved in Stash"; switches, fields and chevrons each line up in one column in every row (task #58)
- Settings keep a short note only where something isn't obvious from the name; the full explanations stay in the docs

### Features

- The search dropdown shows suggestions and matches first, then a line, then your favorites and saved searches

## [11.3.0] - 2026-12-16

### Bug Fixes

- The editor shows the post's tags and tag search again when "Add only from suggestions" is on (task #56)
- "Set the studio automatically" also replaces a host studio like RedGifs, only from a watermark, and says so in a toast (task #59)
- The auto-scroll and settings buttons fill with the theme colour while on, so you can see auto-scroll is on (task #46)
- Performer pictures no longer flash empty when scrolling back (task #47)
- Who's this? shows the real confidence, a no-photo state and keeps your photo
- Edit mode has one done button, after the tags, and the studio, performer and tag fields end in line (task #77)
- Edit mode has no done × after the tags (Stash's fields carry their own ×); leave it with the pen, E or a click outside (task #77)
- With half or finer star ratings, clicking the left part of a star sets that part (2.5 from the left half of the third star); clicking the rating you have clears it
- The rating panel stays in the same place when you rate, centred on the star button

### Features

- After this update everyone opens with Stash's menu once (Settings → Display → Open is reset to With Stash's menu); a later choice sticks

## [11.2.1] - 2026-12-16

### Bug Fixes

- Saved filters with Organized, Performer favorite, Interactive, Has markers, Is missing, Orientation or Duplicated load: these are sent in the shape Stash expects instead of as {modifier, value} (fixes #22)

## [11.2.0] - 2026-12-16

### Features

- The GIFs page opens with Stash's menu by default; Full screen is a choice in Settings → Open

## [11.1.2] - 2026-12-16

### Bug Fixes

- The rating picker stays open with half or finer stars, so clicking a star again takes off part of it as in Stash; it closes after one click with whole stars
- The rating picker is anchored to a box over the star and its rating, so it's centred on both instead of being nudged by a guess

## [11.1.1] - 2026-12-16

### Bug Fixes

- Rating picker has no hover box behind a star and no number beside the stars, so it doesn't jump in width or leave a gap

## [11.1.0] - 2026-12-16

### Bug Fixes

- Who's this? automatic check looks at once, then backs off (2, 4, 8 s more) and stops after 30 s of play on a post, instead of every 20 s for as long as it plays
- Show performers hint says ML performer suggestions don't suggest performers who aren't shown
- Settings groups draw their own chevron, so themes that hide Stash's collapse button (Refract) still show it
- Read on screen highlights the suggested name's words even when the name is split across lines
- A studio shown as text (no logo), suggested or set, sits in the same box as a logo with its name centred, so text and logos line up
- An added studio's flare starts as soon as it is set, not after the save returns
- Studio logos and text studios line up with the left edge of the performers and tags under them
- Who's this? link pills are frosted with white text and the site in grey, not the theme's link colour; long handles end in an ellipsis
- Who's this? links use Stash's own tag pill (tag-item badge), like tags and performers, so the theme styles them
- Who's this? crashed opening a suggestion (loadMatchLooks returned a promise, not its first/all pair)
- Drop the Cam chip from the Who's this? card for now
- The confidence chip's hover works (the card bottom ignored the mouse) and says what the score is made of, face match alone included
- An added performer or studio drops in once, smoothly: the drop starts with the first frame and when its picture has loaded, the saved copy keeps the picture already shown, and both use the same drop-in and glow timing
- When the guesses stop, the last guess is erased and Who's this? types back in, instead of the text jumping
- A performer or studio added by hand drops in and glows like one added from a suggestion, with the same code
- A tag added by hand flashes like an accepted suggestion; tags, performers and a picked studio save through one optimistic helper
- Ratings follow Stash's rating system: the picker is Stash's own (stars at your precision, or decimal), the post shows the rating the same way, and number keys rate 1-5 stars (1-9, 0 with decimal ratings). The feed logs why posts couldn't load, and no longer replaces Stash's cached configuration and saved-filter sort (Apollo cache warnings)
- No empty gap after the stars in the rating picker

### Features

- Display settings get Performer size, Tag size and Button size sliders, and Studio logo size goes up to 300%
- Settings switch groups expand and collapse with Stash's SettingGroup; Edit button moves under Show on posts
- Every setting with sub-settings is a collapsible group; settings window drops its title
- Settings tidy-up: ML tab moves after Display, Studio joins Show on posts, "Add performer" text joins Performer extras, Short video cutoff sits under Shorts, clearer names
- Who's this? shows the photo across the whole card, the name without "Is this ... ?", confidence as a chip, and Read on screen as a fold with every line
- A suggested studio that isn't in Stash yet gets a New · StashDB link to its stash-box page, so it can be checked before clicking to add it
- An added studio's logo drops in and glows twice in the accent colour, like an added performer (not in lite mode or with reduced motion)
- Read on screen links a line that is a studio's website (REALITYKINGS.COM) to that site, and shows StashNet's other links (profiles, subreddits) as pills
- Who's this? links read on screen sit in one row above the name (+N for more), the lines read open from a text button next to i, and hovering the confidence shows face + name on screen
- Who's this? shows the post's own frame, blurred and slowly drifting, behind the card while photos load (not in lite mode)
- The Read on screen button uses the captions icon (outline off, solid on)
- A suggested studio that isn't in Stash yet is one accent pill: + name, a NEW mark and a round link to its StashDB page
- Who's this? suggestion fits in one row (J2): smaller ring, name, confidence and Let me check, with No and Yes as icon buttons on the right; less of the photo covered
- Who's this? types guesses only while a look is coming up (2 s before) or running, and stops when it stops looking; new How often it checks setting: Once, Relaxed or Aggressive
- Who's this? details (i) show a figure with where tattoos and piercings are, beside a short stat list (age, flag and country, height, body), with hair and eye colour swatches and the marks as chips (H2c); new page part sheet.mjs
- While a suggested performer's photos load, Who's this? shows one of Stash's own default performer pictures (for the genders you show), then fades the photo in
- For you learns from every feed by how posts look: a post watched to the end or looped is sent to StashNet with the next For you page (no extra calls), and one-star ratings are learned by StashNet; tag and performer scores no longer reorder For you, and skips count for nothing
- A post counts as liked for For you when watched longer than most posts of a similar length (top fifth per length group, kept in the browser), not just finished, so short clips aren't favoured; until 20 of a length, finishing or looping counts. Docs: ratings judged against how you rate

## [10.4.0] - 2026-12-15

### Bug Fixes

- The studio swap suggestion sits in a box like the logo, centred on the same line
- Who's this? titles wrap instead of being cut off
- A studio whose picture is a square photo or avatar shows its name instead of a tiny picture; a logo that fails to load does too
- Small fixes from a review: consistent Who's this? wording, labels on icon buttons, plain-words feed errors with Try again, Played 1 time, tooltips, reduced-motion and lite fixes, search items show full names and scroll into view, docs match the page
- The rest of the review: tablet search keeps the tabs and its text, bigger phone buttons, full name on the open phone tab, saved-search toasts, search results as an accessible list with no cap, StashNet timeout, empty-feed hint for filters, Is this line, tour key hints only with a keyboard, settings wording, release notes link
- The update notice asks Stash for the plugin source's version again (Stash reads the index right then), not GitHub
- The seek bar is easier to grab: a 20px hit zone (was 14px) under the same 3px line, and it can be dragged with a mouse or finger while vertical swipes still move the reel
- Who's this? shows at least a 90% match when the face matches and the name is read on screen, like an @handle already did
- Converted videos stop costing CPU when not watched: only the post on screen opens a stream Stash has to convert, and pausing one keeps the frame and drops the stream, picking up at the same second on play
- Who's this? waits 20 s after every automatic check, also when nothing new was found, instead of asking StashNet every 2.5 s

### Features

- The update notice checks GitHub's latest release itself (kept 12 h), so it shows without clicking Check for updates first
- A suggested studio pops in as its logo (name when it has none), the studio row is centred so logos line up with text, and What's new says when a newer StashGifs is out (the gear's dot waits until it's read)
- Square studio logos get a bigger square box of the same area instead of the name; smaller search box without hint text
- Edit mode can change or clear the studio with Stash's studio picker; a Studio logo size slider in Display settings
- [**breaking**] Delete the standalone app; the GIFs page is the whole plugin. Lite mode is now a setting (Automatic, On or Off, saved per browser)
- Who's this? links each @handle read on screen to its profile when StashNet gives a url, with the same site pill as under a matched name, so a handle with no performer still links

## [10.3.2] - 2026-12-15

### Bug Fixes

- Phone tabs keep their names and scroll instead of shrinking

### Features

- A Cam chip next to the studio when StashNet reads a cam stream's overlay on screen
- Who's this? shows one suggestion at a time; a No looks again for a moment and brings the next sure one, its photos already loaded
- No in Who's this? goes back to the video; the circle keeps searching and the next sure match comes up a few seconds later, with Undo for the earlier No's
- A visual search, More like this or Stash filter from search stays as a tab you can go back to, until the next one replaces it
- Shorter header: search folds into a magnifier on mid-size screens, tab names stop at 12 letters, the update notice is a dot on the gear (and a link in Settings), the open tab stays in view on phones
- Is this? links the suggested performer's profiles written on screen (StashNet's handle urls); Report an issue replaces the GitHub link in Settings; fix Undo after a No
- Studios show their logo, small, instead of the name (the name stays when a studio has no logo)
- The cam recording mark is a Camgirl chip in Is this? instead of next to the studio; smaller studio logos
- Who's this? takes the cam recording mark from StashNet's text answer too, so the Camgirl chip shows without studio suggestions
- Studio logos sit in a fixed-size round pill, scaled to fit, so wide and square logos read the same size
- Favorites can be one of the two feed tabs
- Studio logos drop the pill background and get a stronger shadow, so they read on bright and dark video alike

## [10.3.1] - 2026-12-15

### Bug Fixes

- A studio suggestion goes away once it is the studio (a studio just added from StashDB included); page rebuilt for the 10.3.1 notes

### Features

- Make a marker of a random clip (pin button, recent tags first, Stash's tag picker)
- A face match whose handle StashNet reads on screen counts as 90% sure, comes first and says @handle on screen
- For you is always a tab while ML is on; before StashNet has anything to pick, and after its picks run out in a small library, it carries on with the Everything mix
- Suggest a watermark's studio that isn't in Stash yet (StashNet's new_studio); clicking adds it from StashDB with its links and sets it

## [10.3.0] - 2026-12-15

### Features

- Saved scene filters work as feeds (as clips); filter type shown in Feeds; a line says how to add feeds when nothing is saved

## [10.2.3] - 2026-12-15

### Features

- For you shows once StashNet has indexed your content; docs explain how it learns

## [10.2.2] - 2026-12-15

### Bug Fixes

- A real suggestion finishes typing while paused; only the guessing stops
- Rename the read-text length limit so it doesn't clash with the seen list
- For you shows the normal feed until you've liked something, and StashNet problems read in plain words
- Text read on screen shows each watermark once, even when frames read it slightly differently

### Features

- A performer picked from the search shows the normal Is this view to confirm; No goes back to the ?
- No lead line above a picked performer
- No on a picked performer closes the dialog
- When no one is recognised, show the text read on screen so you can see reading works
- For you is a fixed first tab while ML is on; Feeds picks up to two of your own between it and Everything
- Show the text read on screen under a suggested performer too
- The text read on screen can be selected and copied

## [10.2.1] - 2026-12-15

### Bug Fixes

- The Let me check card uses the first loaded photo when the match has no profile picture
- The ? in No one recognised takes clicks
- No theme outline inside the No one recognised search
- The No one recognised search is the theme's own select, without our box or outline overrides
- No pointer cursor over the video, like Stash's scene player
- Removable tags keep the # mark
- None for both feeds keeps just Everything instead of refilling them

### Features

- Take the tour from the What's new card
- Let me check keeps the suggestion in a small card while the post plays on; Yes and No are theme buttons
- The Let me check card is just a bigger photo; the typed name says who
- Click the ? to search or add a performer when no one is recognised; clicking away from a suggestion means Let me check
- Shorter No one recognised line
- The No one recognised search uses the editor's look, no helper text
- No one new asks Do you disagree?
- Remove tags in the editor even when the tag search is hidden; clearer × on performers; All performers are already added
- Typed guesses and tag suggestions stop mid-word while the post is paused
- Bring back the edit button as a setting (Display → Posts, on by default); roll back the removable tag chips

## [10.2.0] - 2026-12-15

### Bug Fixes

- Tour cards keep a gap from what they point at
- Tour cards sit on a fixed side of each control and stay on screen
- The add-performer tour card sits above the post's info instead of over it
- Restore the greyed-out look and plain control box for settings that are off
- Settings inputs look like fields you can type in
- Settings rows keep switches beside their text on narrow screens; clearer New to you colour
- Take the accent from the theme's switch colour; settings rows keep side padding inside themed cards
- Read the theme's accent and panel colour from whichever Stash element carries them, so translucent and gradient themes like Refract come out right
- The theme note's GitHub link shows as a link in every theme; docs: theme troubleshooting
- Hover cards are the theme's own card, with no panel of ours behind them
- Tour steps anchor to the most visible match, so the performer and tag step points at the post
- During the settings tour the window moves right so the card fits beside it
- Tour links show as links in every theme

### Features

- Fewer settings: merged suggestion, search and gallery choices; cut what needs no choice
- Choose how the GIFs page opens: full screen, with Stash's menu, or as you left it
- Optional tour for new users: feeds, search, ML, like, add performer and each settings section
- ML settings stay visible and grey out when ML is off; search choices sit under ML features
- Ask every user once whether to take the tour; settings steps dock in the window's corner
- Tour shows the post's button column and the wand; docs cover the tour and the new ML settings
- The tour skips the ML card while ML is off
- The tour outlines the whole performer and tag area in one step
- The performer circle turns into × while editing, like the tag +
- Livelier tour cards; settings card keeps an even gap; settings window fits small screens
- Clicking outside the tag and performer editor closes it, without pausing
- Drop the pen button; the + after the tags and the E key open the editor
- Settings show one switch per row; groups get a heading row and indented switches
- The performer search opens next to the performer circle; tags keep theirs below
- While editing, each search box takes its row's place, so tags and performers show once
- With no feeds set, fill the two tabs with For you and the user's Stash filters at random
- Explain My searches vs Stash filters in the Feeds setting and docs; label the groups
- One For you mix with presets and a bar; settings controls line up on the right
- A note in Display and the tour: StashGifs follows your theme, report anything off on GitHub or to the theme
- The tour drops its ML card; Settings → ML covers it
- Settings tour steps sit left of the window, outline the page they describe, and follow the section you open
- The tour lives in its own part; it ends by closing Settings with a thank-you card, links and a success burst
- ML settings in groups: ML, Performers, Tags and studios, Adding, Search
- Performer circle text moves to Display; ML types out guesses only with Suggest performers on Automatically
- For you's New to you becomes Not seen lately: never watched first, then what you haven't watched longest
- Performer circle text applies without ML; with ML suggestions on, Who's this? always shows

## [10.1.0] - 2026-12-15

### Bug Fixes

- Follow the theme's corner radius even when its CSS loads late
- Read the theme more faithfully
- The volume panel doesn't stay open after clicking the sound button
- Performers and the Who's this? circle share one box, so the drop-in lands in place
- The dark fade under the post spans the full width, so no light strip behind the buttons
- Visual search text and ML labels show again
- Only performers with a stash ID get the verified check

### Features

- Hovering a performer or studio shows Stash's own card, like tags do
- Typed performer names end with a ?, so the circle looks like it's asking
- Everything is always the last tab, filters open it, and performer guesses type calmer
- A What's new card after an update, from the release notes' Highlights
- The settings window shows the running StashGifs version
- No Open the full app link in the settings window
- Removing the last filter goes back to the feed you were on
- A performer added from Is this? lands with a success cue
- The check on a performer added from Is this? stays
- The visual search, saved filter and More like this tab has no quotes or x
- A verified check on every performer linked to StashDB
- Set the studio automatically, and a small flare when a studio or tag is added
- The GIFs page opens full screen, with a setting to turn it off
- A Start with sound setting

## [10.0.0] - 2026-12-15

### Bug Fixes

- Tier badge photos crop from the top so tall portraits keep the face; page tags spaced like the app
- Closing "Is this?" or settings no longer scrolls back to an earlier post
- The match % circle on "Is this?" was cut off at the photo's bottom edge
- The scan line on "Is this?" stays on the photo, and is left out in light mode or with reduced motion
- Leave the "Is this?" effects out on weak devices instead of in light mode
- The progress bar was invisible after the theme removal
- Accent colour follows Stash themes that only recolour buttons
- "Is this?" no longer suggests someone already on the post
- Edits on a post survive coming back to the feed
- A fresh visit to the GIFs page gets a new feed; only Back restores the last one
- The search bar appears all at once with a short fade
- Suggested tags sit in line with the post's tags
- Suggested tags use the same badge as the post's tags, so size and line match
- Suggested tags show up; each types itself out in turn, then stays clickable
- Suggested tags appear more often, and an empty answer erases the guess
- A suggested tag you add stays where you clicked it
- The match confidence applies to every face suggestion
- The | goes away with the suggestions when there are none
- Bring back filterOnClick and MoreToggle
- The placeholder text only shows on posts without performers
- "Is this?" says No one new when the post already has performers
- A face match whose name is written on screen is suggested even under the confidence
- After Yes, the typed name hands over to the performer without a double
- Stash saved filters sorted Random shuffle anew each time
- A Stash saved filter with its own sort keeps that exact order
- Typing in the search box no longer pauses the post
- Clicking the video to close "Is this?" doesn't pause it again
- A performer added on a post with performers drops into the ring too
- A performer you just added shows even if their gender is hidden
- Is this? leaves out genders the page hides; one name per suggestion
- Hide tag search hides the + after the tags too
- Adding a performer you already have is instant, with photo, and no toast
- Handles that are a misread of the suggested name are hidden too

### Features

- Settings button shows three dots, like the app
- One centred toolbar, HD moves into settings as Video quality
- Feeds setting, saved filters in the filter panel, performer pictures and age
- Click to filter, bookmark, tier badges, title and auto-hide settings
- Show 10 tags and 3 performers, then a toggle for the rest, like the app
- ML main switch in both versions; page settings rebuilt like the app's
- The app's icons, compact settings, pause while settings are open
- For you follows the ML switch; GIFs page uses Stash's own shortcuts
- 1-9 and 0 rate the post again (0 = 10); r + digits still works
- ML performer suggestions on the GIFs page
- ML features says it requires StashNet, with a link; no 'not here yet' notes in settings
- "Is this?" as one card: performer photo with the face inset, dots for the other matches, round No/Yes
- "Is this?" opens at once on the frame you're on, scanning it, and fills in the match in the same card
- Videos pause while a search box, picker, window or popover is in use
- "Is this?" side by side, the frame next to the performer, with the match % on the seam
- "Is this?" back to one picture with the face inset; just "Is this" above the name
- Performer details on "Is this?" (i), and the match % on the face circle
- Turning ML on opens For you, adding it as a feed tab when there is room
- No theme settings inside Stash; the page uses Stash's own colours
- Undo a No on "Is this?" (U), and No on the last match no longer closes the window
- A No on "Is this?" is forgotten once you scroll away from the post
- One weak-device check for the whole page; all heavy effects off behind it
- Follow the Stash theme's panel colour, muted text, rounded corners and text-on-accent
- "Is this?" match % as a ring around the face that fills to the score
- "Is this?" answers as a split No | Yes bar, with "Not sure, ask me later" above
- "Is this?" face circle shows a tight square crop centred on the face
- Volume slider pops out of the sound button
- The app's ML look on everything ML
- Show StashNet's face picture when the frame on screen has no face
- Filters live in the search box, like the full app
- Marker title search and Save search, like the full app
- For you learns from watch time
- Suggested tags while playing
- Suggested tags ask after half a second, like face suggestions
- Suggested tags ask after 2 seconds of playing, to spare slower ML servers
- The suggested-tag shimmer shows from the moment a post is on screen until the suggestions arrive
- Suggested tags look like the post's own tags, and type a guess while StashNet looks
- Long tag lists fade out with Show all, and suggestions get their own line
- When the suggestions are done, the # is backspaced away too
- "Is this?" shows StashNet's face picture when the frame on screen has no face
- "Is this?" also reads names on screen with StashNet's text reading
- Studio suggestion from watermarks, and @handles on screen
- Suggested tags type out right after the post's own tags again
- Tags stop at 8 with an "N more" button, suggestions after it
- Opens on the feed you used last instead of always For you
- Performer placeholder with ML on and off, and a wand for More like this
- "Who's this?" types itself out when a post comes on screen
- Performer rating rings replace the tier wreaths
- Who's this? types real performer names, sharing the tag typing; no StashDB tick
- Rating rings in 20 steps on a curve, so high ratings stand apart
- The performer placeholder types the name "Is this?" is asking about
- A performer added from "Is this?" drops into the ring
- A + after the tags opens the editor, and closes it again
- No @handle chips; performers are suggested by name only
- The GIFs page inside Stash is the default; the standalone app is the option

## [9.6.0] - 2026-12-14

### Bug Fixes

- Wait for the feed tabs instead of crashing while saved filters load

### Features

- Stash saved filters as feed tabs

## [9.5.1] - 2026-12-14

### Bug Fixes

- No full-library path count, blank file types means all, longer timeout

### Features

- HD quality cap, shared with the app's max resolution
- Edit tags and performers on a post

## [9.5.0] - 2026-12-14

### Features

- "all" file types option skips the file type filter

## [9.4.0] - 2026-12-14

### Bug Fixes

- Mix hint says random clips
- For you follows the Mix setting, and the page's auto-scroll seconds are a minimum
- Auto-scroll starts as the loaded settings say
- Keep a saved filter's folder criterion

### Features

- Mix setting, how many of each kind a page brings, shared by the app and the GIFs page

## [9.3.0] - 2026-12-14

### Features

- GIFs page inside Stash, switched on in Settings → Plugins → StashGifs

## [9.2.0] - 2026-12-14

### Bug Fixes

- Gallery picker searches Stash instead of loading every gallery

### Features

- Settings footer without the Buy me a coffee link
- Automatic performer ID checks after half a second of playback instead of 2.5 s

## [9.1.0] - 2026-12-14

### Features

- Require StashNet plugin API 2 (StashNet 0.19.1 and later)
- For you counts scenes played in Stash as watched
- For you keeps a fifth of each page for never-watched posts
- Setting for For you's never-watched share
- ML results load a page at a time, and a quiet hint when a StashGifs update is out
- End card without the Buy me a coffee link

## [9.0.0] - 2026-12-13

### Bug Fixes

- For you mixes performers; default tab hides its pills after a reload
- Open with the tab header instead of flashing the search bar
- For you tab only while ML can do it; default and Feed tabs without ML
- Same header with ML on or off; the tab row always shows
- Performer spacing copes with partly built feeds (tests)

### Features

- For you learns from what you watch and mixes in random picks
- For you puts posts you've seen last; require StashNet plugin API 1
- Feed and For you tabs under the search bar
- For you, your default and Feed tabs; For you can be the default
- TikTok-style header: centred feed tabs, search behind an icon
- Original header back, feed tabs as a segmented control below it
- One unified header: logo, search pill, settings, and text tabs below
- See-through, rounded floating header
- Feed tabs in line with the search bar (under it on phones)
- Compact header, centred and no wider than the feed
- With ML on, the search bar says Search anything in ML colours
- Pick up to three feeds as tabs; header only as wide as its content
- Drop the For you chip from search suggestions; it's a tab now
- Space out performers in every feed
- Searching from For you switches to the normal feed with that search

## [8.2.0] - 2026-12-13

### Bug Fixes

- No suggested tags in the Add tag dialog when they show inline
- Hide the ghost tag once suggested tags are shown
- Count a post that fills most of the screen as visible for suggestions
- Cap tag and performer dropdowns at 40% of the screen and scroll
- Keep the StashNet hover hints inside the post

### Features

- Suggest tags inline while a post plays
- "StashNet" in shown text links to the StashNet page
- AI # on suggested tags and an animated ghost tag while suggesting
- Exact tag matches first and more results in tag search
- Show an added tag right away and save it in the background
- Remove tags right away and save in the background; fix missing ghost tag
- Hover hints on the ghost tag and the auto-searching performer chip
- Options to hide tag and performer search while ML suggests them
- Options to leave tags and performers out of the search bar
- Options to leave studios and saved filters out of the search bar

## [8.1.0] - 2026-12-12

### Features

- StashNet plugin API 1 (needs StashNet 0.15.0)

## [8.0.0] - 2026-12-12

### Bug Fixes

- Guide new users through the ML setup

## [7.38.1] - 2026-12-12

### Bug Fixes

- StashNet warnings keep the status line green, with an asterisk
- Show ? while StashNet is checked
- Matching status icons, drop the StashNet intro line

### Features

- One StashNet status line from its health checks
- Show a progress bar while StashNet is checked
- Show StashNet's health as icons
- Keep the StashNet status in place while checking
- Point ML settings users to StashNet's setup guide

## [7.38.0] - 2026-12-11

### Bug Fixes

- Auto face pop-up uses the same score as the dialog, so it honours the threshold
- One auto face check again; the dialog keeps the auto check's score when it was higher

### Features

- Call the AI features ML features

## [7.37.0] - 2026-12-11

### Bug Fixes

- Drop the fake post layout from the loading card, keep the spinner
- Loading card uses the theme background instead of its own grey
- Unloaded clips show their frame and a spinner instead of black when scrolled back to
- Scrolling back shows the previous clip again instead of a black screen

### Features

- Compact Saved row with See all, and AI suggestions mix in a random pick
- Saved row shows three random picks; See all is sorted and filterable
- Default filter setting
- For you chip asks StashNet for a term you might like; panel lines up with the search box
- For you shows posts that look like your favourites
- Loading state shows a shimmer skeleton and the clip's frame instead of a black screen

## [7.36.0] - 2026-12-10

### Bug Fixes

- Picking a tag, performer or studio filter releases the search bar
- Picking a saved filter or search releases the search bar too
- Tag suggestions in the Add tag box of clips and images
- The Add tag box keeps its size while suggestions load

### Features

- Auto-scroll Move on and minimum seconds are one row
- Settings regrouped into four sections with chip rows
- Split Feed settings into Content and Playback
- Drop the section title above settings; the sidebar already says it
- Keyboard shortcuts live in settings
- Search panel is one chip style: Saved and Suggested
- Suggested shows three tags and three performers, from your taste with AI on
- Suggested tags fill the search list until you type
- Only suggest tags that at least 25% of the look-alikes share
- AI suggests keywords you might like instead of scene titles
- "Suggesting tags" with the AI glow while suggestions load
- With AI on, keyword suggestions replace the random tags and performers
- AI suggests performers you like too

## [7.35.0] - 2026-12-10

### Bug Fixes

- Smoother page load: black skeleton like the posts, video fades in on its first frame
- Call it "Visual search" instead of "AI Search", like StashNet
- Tap the black bars to pause, search bar releases keys after searching
- Clicking anywhere outside the search releases the keyboard
- AI settings icon gets the same colour glow as More like this
- AI status buttons sit on the right and look like the other settings fields
- Nothing plays or auto-scrolls while settings is open

### Features

- "Add tag" suggests tags from similar-looking posts, best first
- Tag suggestions also look at the frame on screen
- Add performer, add tag and create marker open in one spot
- AI settings come first on the Post tab, marked with the sparkles icon
- Feed pauses while settings is open and resumes on close
- Settings get a left sidebar, search, and one clean row style
- Drop seven rarely-changed settings
- Fewer, merged settings and an Advanced section
- Theme colour pickers only show when Custom is picked
- Tag suggestions come from the frame on screen
- Pop-up % hint gives the range, default and a suggested value
- Warn when StashNet is too old to use the frame on screen

## [7.34.0] - 2026-12-10

### Bug Fixes

- Start StashNet's face gallery task by the name the installed version has
- StashNet tasks are now "Update face gallery" / "Update search index"
- No comment on runTask (CI allows none)

### Features

- AI search by look and "More like this"; fonts served by Stash

## [7.33.0] - 2026-12-10

### Bug Fixes

- Drop a code comment (no-comments test)
- Yes answers straight away; pressed buttons no longer shrink
- Adding a tag closes the search straight away
- AI status line always says something; AI settings get their own box

### Features

- "Is this …?" panel with Yes / No / Maybe
- Comparison panel with captions, links and more pictures
- Browse a performer's pictures with arrows and swipe
- Each suggestion shows its own face
- "Is this" and the name side by side
- Browse the faces on the "Is this" side too
- Buttons show when they're pressed, the same way everywhere
- Ripple and haptic tick when pressing buttons

## [7.32.0] - 2026-12-10

### Bug Fixes

- Show performer image when adding from AI suggestions
- Confirm StashNet actually installed before reporting success
- AI wording for StashNet 0.4.0
- Dialogs that open upward grow upward
- Upward dialogs keep their buttons visible
- AI suggestions search again every time the dialog opens
- Reel auto-scroll waits while a dialog is open on the post
- Upward dialogs keep their size; the list grows above them
- Upward suggestion lists use the room above; round pictures
- AI suggestion list always shows all three suggestions
- A performer can't be added to the same post twice
- The feed doesn't scroll while a dialog is open on a post

### Features

- AI performer suggestions via Immich machine learning
- Learn faces from performers' scenes and images
- Suggest performers from StashDB/FansDB faces (face-crawler database)
- Learn more faces from tagged content and match on averaged clip frames
- Suggestions from StashNet's one face database
- AI suggestions check for StashNet and install it for you
- Suggestions for people without Stash IDs
- Add-performer chip also on posts that have performers
- Compare the face with each suggested performer
- Links to check a suggestion; comparison always shown
- Face comparison as a large panel beside the dialog
- Dialogs open upward near the bottom; centered comparison panel
- Send the playback time with AI suggestion requests
- Cleaner add dialogs; best match nearest the search box; score badge
- Add dialogs without buttons; name search looks like AI suggestions
- Show only the top three results when searching performers and tags
- Find faces automatically; lean add dialogs
- Elegant "thinking" animation on ? while auto mode is on
- Auto mode twinkles instead of spinning
- Colourful sparkles in the middle of ?; auto pop-up from 40%
- Setting for the automatic pop-up threshold
- AI glow inside the ? ring in auto mode

## [7.31.0] - 2026-12-06

### Features

- Add Unrated only filter to the feed (#11)

## [7.30.0] - 2026-12-06

### Features

- Slashdir theme preset
- Full theme support for presets
- Separate shorts from long scenes in the feed (#10)
- Slimmer video progress bar
- Hairline video progress bar with a larger hit area

## [7.29.0] - 2026-12-04

### Features

- Minimum-time auto-scroll mode

## [7.28.0] - 2026-11-16

### Features

- Hide mobile browser bars on the first swipe

## [7.27.0] - 2026-11-16

### Bug Fixes

- Stop the mobile reel getting stuck between posts and losing its place on rotation

### Features

- Keyboard shortcuts for play, mute, favorite, o-count and bookmark, with a ? help card
- Add a keyboard shortcuts button to the header on desktop

## [7.26.0] - 2026-11-12

### Bug Fixes

- Show all aspect ratios natively in reel mode

### Features

- Seek the current video with the left/right arrow keys

## [7.25.0] - 2026-11-09

### Features

- Mobile-friendly settings with drill-down pages and picker sheets
- Remove StashDB discovery panel and Whisparr integration

## [7.24.0] - 2026-11-08

### Features

- Short-form tag and folder scope, play markers to end, long random scenes (#9)

## [7.23.2] - 2026-10-23

### Features

- Show only the latest release in what's new, with a link to all releases

## [7.23.0] - 2026-10-23

### Bug Fixes

- Restore performer birthdate for age chips, guard settings modal open, keep fresh scene tags over stale batch reads
- Route every filter reset and query build through one FilterState (studio, marker and date-range drops)
- Apply server-synced settings through the same path as edits, drop duplicate player destroy and skeleton wipe
- Surface transient lookup failures instead of treating them as empty results
- Correct heart state after failed toggles, keep add-tag dialog attached, detect load failures on the player, limit discovery jiggle to one card
- Stop cache-busting stream URLs so transcodes can be reused; page gallery loading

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


