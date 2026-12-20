# ML features

They need [StashNet](https://github.com/evolite/stashnet). Each feature turns on once StashNet has what it needs: For you, visual search, drift and suggested tags need its search index; Who's this? needs its performer gallery. Their settings sit in the tab they belong to, marked **StashNet**; until then they're greyed out and say what's missing.

## For you

A feed picked for you. It's the first tab while ML is on.

![For you learns from your hearts, O's, ratings and watch time, and mixes your taste, posts not seen lately and surprises](../foryou.svg)

### How it learns

- **What you like**: anything you heart here, and scenes and images with an O or in your top quarter of ratings in Stash. Ratings are judged against how you rate, so it works with any rating system.
- **What you watch here**, in any feed: a post you watch longer than most posts of a similar length (your top fifth for that length) counts as liked by how it looks, so short clips aren't favoured just for being easy to finish. Until it has seen 20 posts of a length, watching to the end or looping counts. A liked post brings a few look-alikes into the next pages. Skipping counts for nothing. The next For you page sends them to StashNet, which keeps them for everyone using this Stash.
- **What you rate low**: your bottom tenth of ratings is a dislike. For you shows posts that look like it later, and for your bottom twentieth leaves out ones that look almost the same. A rating in between counts for nothing. A low rating wins over O's.
- StashNet keeps how each of these looks, so they still count after you delete the post. **Forget my taste** under Visual search on **Settings → Tools → StashNet** clears them.
- Until you've liked something, and while StashNet is still indexing, For you shows the same mix as Feed. In a small library, once it has shown every pick it carries on with that mix too.

### What each page is made of

**Settings → StashNet → For you mix** sets the parts:

- **Your taste**: posts like the ones you watch and like.
- **Not seen lately**: also your taste, but posts you've never watched, then the ones you haven't watched in the longest time. Scenes played in Stash in the last week don't count.
- **Surprise**: anything from your library, so it learns what else you like.

Pick **Familiar**, **Balanced** (the default) or **Explore**, or **Custom** to set the parts yourself.

## Visual search

Type anything in search and pick **Find "…"** to find posts by what is in the picture, for example `red dress`.

## Drift

![Auto-scroll drift goes from a post you watched to one like it, then one like that, and stops when you scroll yourself](../drift.svg)

With **Auto-scroll drifts** on (Settings → General → Playback) and auto-scroll on, whenever auto-scroll moves on (when it does follows its own Loop once or Interval setting), it goes to a post that looks like the one you watched, then one like that, and so on. Scrolling yourself stops it.

While it drifts, a **Drifting** chip sits in the search bar (it hides with the bar). Tap it to steer the drift by the playing post's performers, tags, studio and kind (markers, scenes or images): tap a choice once to drift towards it, again to drift away from it, and a third time to let it go. Steering prefers what you picked and never stalls: when no look-alike has it, the drift takes the closest one anyway. Kind is the exception: towards Markers means only markers. Scrolling yourself ends the drift and forgets the steering, and never lands on a look-alike: one is only put in the feed when auto-scroll moves on.

## Who's this?

Turn it on with **Settings → StashNet → Suggest performers**.

- Click the **?** at the end of the performers' faces to ask who is in the frame.
- A performer you create in the editor by typing a new name gets their face from the frame on screen as their picture in Stash. StashNet finds the faces, skips every face it recognises (a match at least as sure as **Match confidence**), and gives the largest unknown face to the new performer; create two at once and each gets a different face. Nothing happens if the video isn't showing a frame yet or no unknown face is in it, and performers that already existed are never changed.
- With **Suggest performers** set to **Automatically**, it types out guesses next to the circle and asks by itself when it recognizes someone new. It looks once a post has played for 2½ seconds, and again at 5 and 9 seconds if it found no one; after that it leaves the post alone until you reload. After you close a suggestion it made by itself, it stays quiet on that post for 30 seconds.
- **Yes** adds the performer, creating them from StashDB if they're new, with the details StashDB (or FansDB) has on them: gender, birthdate, country, measurements, aliases, links and so on, plus those of their tags you already have. If the details can't be fetched, they're created with name and picture, and a message says so. **No** closes it and the post plays on; when there's another likely match, it comes up a few seconds later. **Undo** (<kbd>U</kbd>) there brings back the ones you said No to.
- **Let me check** (<kbd>M</kbd>, or click outside the dialog) puts the suggestion in a small card at the bottom left and lets the post play on. Click the card or the circle to answer.
- **No one recognised?** The card marks the face it looked for on the frame and shows it in the circle (**No face found** when there's none clear enough). Click the circle: it closes and the performer editor opens, where you can pick someone or type a new name (a new performer gets their face from the frame, as below).
- **Match confidence** sets how sure a match must be before it's suggested.
- When the suggested performer's handle is written on screen, its profile is among the links above the name (for example **@ann_rose onlyfans**).
- A face whose name or account handle is written on screen (with StashNet's text reading on) comes first: it counts as 99% sure when the face itself matches at least 60%, and at least 90% otherwise.
- The suggestion shows the performer's photo across the whole card, with the confidence as a chip under the name; hover it to see the face score and what the name on screen added. Links StashNet read (handles' profiles, studio sites, subreddits) sit in one row above the name, the first three with **+N** for the rest. The text button next to **i** opens **Read on screen**: every line StashNet read in the frame.

## Suggested tags and studio

Turn them on with **Settings → StashNet → Suggest tags** (from what's on screen) and **Suggest studios** (from watermarks StashNet reads). They're separate, so you can have one without the other.

- While a post plays, suggested tags type out after its tags, and a studio a watermark names shows next to the studio. Click one to add it.
- A watermark of a studio you don't have yet (one StashNet knows from StashDB) is suggested too: clicking it adds the studio to Stash, with its StashDB link and websites, and sets it. It shows as one pill, **+ name** with a **NEW** mark; the round ↗ in it opens the studio on StashDB first, so you can check it before adding. **Set the studio automatically** never adds a new studio on its own.
- **Set the studio automatically** fills in an empty studio without asking.

## Privacy

Everything runs on your own machine. Nothing leaves your network.
