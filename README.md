# StashGifs

![Quality Gate](https://img.shields.io/badge/quality%20gate-passed-brightgreen)

A hobby project that turns your stash into an endless scroll of looping content.

## Getting Started

Install it via Stash's plugin system using the `index.yml` file. - https://surging9143.codeberg.page/index.yml

## Features

- **Endless feed** - Scroll through your markers, gifs, and short clips in a continuous feed that loads more content as you go.
- **Configurable** - Select the content yyou want, including random scene positons, markers, images and short form videos. aswell as options such as auto-scroll.
- **Filtering** - Narrow down content by performers, tags, or use your saved Stash filters to find exactly what you're looking for.
- **Interactions** - Favorite content with a tap, add tags to content, rate scenes and images. Each post links back to the content in Stash.
- **Keyboard shortcuts** - `K` play/pause, `M` mute, `F` favorite, `O` o-count, `B` bookmark, arrow keys to step and seek, `1`-`9`/`0` to rate (rating keys can be turned off in settings). Press `?` for the full list.
- **Mobile-friendly** - Touch-optimized interface that works on phones and tablets.
- **AI performer suggestions (optional)** - Click `?` on a post with no performer to get face-matched suggestions from your own performers' profile pictures.

Includes detailed customization!

## AI performer suggestions (optional)

Off by default. Everything runs on your own hardware; nothing leaves your network.

**Requirements**

1. **Python 3 in Stash.** The official `stashapp/stash` Docker image already has it. The StashGifs plugin script uses only the standard library.
2. **An [Immich machine-learning](https://github.com/immich-app/immich/tree/main/machine-learning) container** that Stash can reach. Pick the image tag for your hardware:

   | Hardware | Image tag | Container needs |
   |---|---|---|
   | AMD GPU | `release-rocm` | `/dev/kfd` and `/dev/dri` |
   | NVIDIA GPU | `release-cuda` | NVIDIA container toolkit |
   | Intel GPU | `release-openvino` | `/dev/dri` |
   | CPU only | `release` | - |

   ```sh
   docker run -d --name immich-ml --network <stash network> \
     -v immich-ml-cache:/cache ghcr.io/immich-app/immich-machine-learning:release-rocm
   ```
   The first face request downloads the models and, on a GPU, compiles them. That can take a couple of minutes, once.
3. **Tell Stash where it is**, if it isn't at `http://immich-ml:3003`: set `FACE_ML_URL` in the Stash container's environment.

**Setup**: in StashGifs settings, turn on *AI Performer Suggestions*. The status line below the toggle checks each step and says what to fix. Once it reports no faces learned yet, press *Build face gallery*. Press *Rebuild* after adding performers or changing profile pictures; this can also be run from Stash → Settings → Tasks → *Rebuild face gallery*.

**Where the faces come from**: first each performer's profile picture. The rebuild then also learns faces from frames of the scenes and images a performer is tagged in. Scenes are read from Stash's own cover and marker screenshots first; video is decoded (keyframes only) just for the frames still missing. Tagging already says who is in them, so a face only has to resemble the tagged performer (`FACE_ACCEPT_SOLO`, default 0.25; `FACE_ACCEPT_MULTI`, 0.30, when several performers are tagged). It's still skipped when it resembles another tagged performer, or an untagged known performer clearly better, so co-stars aren't learned under the wrong name. Small profile pictures are enlarged before detection. Performers without a usable profile picture are learned from their solo scenes and clips when the same face appears in at least three frames. When the learning rules change, the next rebuild looks at everything again. The first rebuild can take a while; later ones only look at new content.

**Tuning** (Stash environment): Suggestions compare faces with each performer's average face; for a video the plugin also reads frames spread over the clip (`FACE_CLIP_FRAMES`, 8) and averages them. `FACE_MATCH_THRESHOLD` (single frame) and `FACE_MATCH_THRESHOLD_CLIP` (averaged frames), both `0.25` by default: raise them (for example to `0.40` and `0.35`) for fewer, surer suggestions. `FACE_MODEL` (default `buffalo_l`; also `buffalo_m`, `buffalo_s`, `antelopev2`). Changing the model empties the gallery until you rebuild it. `FACE_MINE_SCENES` (8), `FACE_MINE_IMAGES` (12), `FACE_MINE_FRAMES` (4, frames per scene or clip), `FACE_MAX_PER_PERFORMER` (16) and `FACE_WORKERS` (3) control how much the rebuild learns; `FACE_LEARN_MIN_HEIGHT` (90 px) and `FACE_LEARN_MIN_SCORE` (0.8) keep small or doubtful faces out.

The face model (InsightFace `buffalo_l`) is licensed for non-commercial use.

Quality validated using SonarQubes Static Code Analyzer and [fallow](https://docs.fallow.tools/integrations/agent-skills) .
