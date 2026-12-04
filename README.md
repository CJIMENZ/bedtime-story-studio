# Bedtime Story Studio

[Listen to the stories and read the case study](https://cjimenz.github.io/bedtime-story-studio/)

The player streams the full chapters and offers a separate MP3 download for each episode.

## Add an episode

1. Put the finished MP3 in `docs/audio/` with a stable filename.
2. Append an object to [`docs/episodes.json`](docs/episodes.json) with a unique `id`, a `label`, a `title`, a whole-number `durationSeconds`, and a `src` such as `audio/chapter-10.mp3`. The player displays entries in catalog order.
3. Commit the MP3 and catalog entry together on `main`. GitHub Pages publishes `main:/docs`.

The catalog is the interface for the generation pipeline. The player loads it at runtime.

## Add a released video edition

Add a `videos` array to the episode's existing entry in [`docs/episodes.json`](docs/episodes.json). Give each edition a stable `id` within the episode and a short `label` for its links and player. The episode keeps its existing ID and audio fields.

- For an MP4, use the public GitHub Release asset's canonical `browser_download_url` as `mp4Url`. Use this repository's `https://github.com/CJIMENZ/bedtime-story-studio/releases/download/` path with the release tag and `.mp4` filename. Use letters, digits, dots, hyphens, and underscores for asset names and tags, starting with a letter, digit, hyphen, or underscore.
- Record the release tag in `release.version`, its UTC publication timestamp in `release.publishedAt`, and the asset checksum in `release.sha256` when available. Use a new version for a revised file and preserve prior release assets.
- Add `youtubeUrl` only after verifying the corresponding public video. Use the canonical `https://www.youtube.com/watch?v=VIDEO_ID` link and record the UTC verification date in `youtubeVerifiedOn` as `YYYY-MM-DD`.

Each edition can have an MP4, a YouTube link, or both. The page loads the MP4 player when the viewer opens it and keeps the direct links available. Keep drafts and private storage URLs out of the public catalog.
