# Releasing

1. Add a `## [x.y.z] - YYYY-MM-DD` section to `RELEASE_NOTES.md` that starts with `### Highlights` (one to four short bullets, the main things only: the GIFs page's "What's new" card shows just these). Run `pnpm run build:page` so the page picks them up, then push to `master`.
2. Run the Release workflow: **Actions → Release → Run workflow**, and pick patch, minor or major. Or:
   `gh workflow run release.yml -R evolite/stashgifs -f bump=patch`
3. It tags the next version, bumps the versions, publishes the release and updates the plugin index. Then `git pull --ff-only`.

Never tag or bump versions by hand.
