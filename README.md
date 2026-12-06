# Bedtime Story Studio

[Listen to the stories and read the case study](https://cjimenz.github.io/bedtime-story-studio/)

The player streams the full chapters and offers a separate MP3 download for each episode.

## Add an episode

1. Put the finished MP3 in `docs/audio/` with a stable filename.
2. Append an object to [`docs/episodes.json`](docs/episodes.json) with a unique `id`, a `label`, a `title`, a whole-number `durationSeconds`, and a `src` such as `audio/chapter-10.mp3`. The player displays entries in catalog order.
3. Commit the MP3 and catalog entry together on `main`. GitHub Pages publishes `main:/docs`.

The catalog is the interface for the generation pipeline. The player loads it at runtime.

## Link a released storyboard

Add a `full-storyboard` edition to the existing episode's `videos` array in [`docs/episodes.json`](docs/episodes.json). Use `label: "Storyboard edition"`, the canonical public `youtubeUrl` (`https://www.youtube.com/watch?v=VIDEO_ID`), the exact verified `youtubeTitle` (`Chapter N: EPISODE_TITLE | Full Storyboard`), and `youtubeVerifiedOn` (UTC date, `YYYY-MM-DD`). Keep the episode ID and audio fields. Each YouTube video ID appears once in the catalog.

### Three release receipts

1. **Private Drive.** Confirm that the approved final master opens for its authorized owner. Record the file ID, version, checksum, and access check in the private release record.
2. **YouTube.** Confirm Public visibility in Studio and open the watch page signed out. Match the final cut, chapter number, and title on the [series channel](https://www.youtube.com/@aicoffeeshopdev). Verify that the same watch ID appears once in the [bedtime playlist](https://www.youtube.com/playlist?list=PLHd-1FKKZ91M). Record the watch ID, playlist membership, and verification date.
3. **Pages.** Run `node --test tests/video-catalog.test.cjs` before review. After deployment, select the chapter on [Pages](https://cjimenz.github.io/bedtime-story-studio/), open its watch link, and check the audio player and MP3 download. Record the deployed commit and checked page.

Catalog edits are manual and do not upload or publish media. Keep drafts, guessed links, and private Drive URLs out of the repository. Chapter 18's two existing MP4 editions remain playable and the full storyboard's original release receipt stays in the catalog. Future storyboards use YouTube links.
