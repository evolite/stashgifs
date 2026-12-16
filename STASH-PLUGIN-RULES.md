# Stash plugin rules

How the GIFs page is built. It's a viewer: media first, controls floating over it. The general rules are also the
`stash-viewer-plugin` skill; StashNet is a tool page with its own style (`stash-tool-plugin`).

## Native first

- **Use Stash's own parts before writing your own.** `PluginApi.components` (TagLink, PerformerCard, StudioCard,
  HoverPopover, Icon, LoadingIndicator, TagSelect, PerformerSelect, StudioSelect, SweatDrops, …),
  `PluginApi.libraries` (react-bootstrap, ReactRouterDOM, Apollo, react-intl, Font Awesome, Mousetrap),
  `PluginApi.GQL` hooks, `PluginApi.utils.StashService` and `PluginApi.hooks.useToast`. Write your own only when
  Stash has nothing for it, and say why.
- **Navigation goes through Stash's router**: `Link` from ReactRouterDOM for anything inside Stash. Plain `<a href>`
  only for other sites, opened in a new tab.
- **Data goes through Stash's Apollo client**, so the page shares Stash's cache. No raw `fetch` to GraphQL.
- **Icons come from Font Awesome**, the set Stash ships, through Stash's `Icon`: regular for an outline/off state,
  solid for on. Stash's only icon of its own is the O-counter's `SweatDrops`; use that component for O-counts. No
  hand-drawn SVG icons.
- **Hover cards use Stash's HoverPopover**: performers and studios show Stash's PerformerCard and StudioCard. Tags
  show our own small card (picture strip, name, counts), because theme snippets restyle Stash's tag cards into
  shapes that don't fit a hover card; the tag chip copies TagLink's markup without its popover.
- **Numbers follow Stash's language** through react-intl (`useIntl().formatNumber`).
- **Follow Stash's settings** where they apply: hidden genders, rating system (stars or decimal), language, and the
  user's plugin settings.
- **Prefer the platform over hand-rolled JS** (CSS over script, browser behaviour over custom handlers).

## Follow the user's theme

- **Every colour and corner comes from the active Stash theme.** The page reads them at runtime from Stash's own
  elements (`themeLook`) into `--sg-accent`, `--sg-on-accent`, `--sg-surface`, `--sg-text`, `--sg-muted`,
  `--sg-danger`, `--sg-radius`. Use those, each with a fallback. Need another value? Add a probe; don't hard-code it.
- **Never assume Bootstrap's defaults.** Themes restyle `.btn`, `.card`, `.modal-content`, `.dropdown-menu` without
  setting `--primary`, so `--primary` alone comes out the wrong colour.
- **Re-read the theme when stylesheets load**: theme CSS can arrive after the page starts.
- **Square themes are valid**: a radius of 0 is a real value, not "missing".
- **Fixed colours only where the theme can't apply**: white text and dark shading drawn over video, the red-to-green
  match %, and the ML look: its own fixed colours (no theme accent) on every ML item, the open ML search chip included.
- **No hard-coded fonts.** Inherit the theme's typography.
- **Scope every override** to the page's own classes. Never restyle `.btn`, `.card`, `.popover` etc. globally, and
  avoid `!important` fights with the theme.
- **Popups that leave the page** (popovers rendered into `<body>`) are styled through a body class the page sets
  while it is open, so they match the page and nothing else.
- **One panel look**: menus, popovers, the rating picker and the What's new card share the same frosted,
  theme-coloured panel with the theme's radius and no arrow. Hover cards are the exception: for performers and studios
  Stash's own card is the panel, styled by the theme, with nothing of ours around it (themes frame cards their own
  way); the tag card is our own, in the same card look (theme surface, border, radius, shadow).

## Behaviour

- **Respect reduced motion and weak devices**: every animation has a `prefers-reduced-motion` fallback, and "lite"
  mode drops blur and continuous animation.
- **Don't interrupt watching**: typing in the search box doesn't pause the post; hover cards don't pause it; a click
  that closes a card doesn't also pause it.
- **Filtering always shows Feed**: clicking a tag, performer or studio, or picking one in search, switches to the
  Feed tab (everything mixed). Tabs read: the user's two feed slots, then For you and Feed. A visual search, More like this or a picked Stash
  filter lives in the search box, not as a tab.
- **Even spacing, no jumps**: every gap in the bar is `--sg-bar-gap`; a feed slot is as wide as its name, up to
  `--sg-feed-slot`; the search box has a fixed width (`--sg-search-width`) and holds the temporary feed, so opening
  or closing one moves nothing. Only swapping one of your feeds can change the bar's width.
- **Saved filters keep their own sort order.** Random sorts get a fresh shuffle per visit.
- **Things that drop into place must share one box**: an element that replaces another (a new performer into the
  "Who's this?" circle) uses exactly the same box rules, so nothing jumps.
- **Suggestions follow the user's choices**: hidden genders aren't suggested, one confidence setting covers every
  suggestion, and performers are suggested by name, never by @handle.
- **Keep it simple**: fewer conditionals and less state; remove a condition before adding one.

## Words

- Say **ML**, not AI.
- Every visible "StashNet" links to the StashNet page (`/plugins/stashnet`). Tooltips can't hold links, so don't name
  StashNet there.
- No disclaimers about missing features ("not here yet") anywhere in the UI. Describe what a setting
  does.
- Plain, short UI text: "OK" over "Close" for an empty result; typed guesses end with "?".

## Settings

- Settings live in Stash's plugin config. `configurePlugin` replaces the whole map, so anything that saves must keep
  keys it doesn't own.
- Keep existing localStorage keys (seen history, HD, mute, last-seen version) so people keep their state.
- One switch per row. A group of on/off choices (Search shows, Show on posts, …) is a heading row followed by one
  indented switch row each, never switches side by side.

## Code and shipping

- **The page source is `page/`**, in parts by area. `pnpm run build:page` joins them into the single
  `stashgifs/stashgifs-page.mjs` and `.css` that Stash loads. Never edit the built files.
- **Tests guard the build**: stale built files, parts that use something before it is declared, hand-drawn icons, and
  missing release highlights all fail `pnpm test`.
- **pnpm only.** Run `pnpm test` before every push. No explanatory comments in source.
- **Commit and push finished work** without asking. Ask before releases, tags or visibility changes.
- **Deploy to the live Stash** from the `~/Projects/stashgifs-live` worktree with `./deploy-local.sh`; the user
  hard-refreshes. Another session may be using the main checkout, so never switch its branch, never reset it, and
  push only your own commits.
- **Releases** follow [RELEASING.md](RELEASING.md). Each release's notes start with `### Highlights`: one to four short
  bullets, the main things only. The page's What's new card shows just those, with a link to the GitHub release.
- **Measure before calling something faster**: the local profiler records real timings from the live Stash.
