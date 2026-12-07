# Bedtime Story Studio

[Listen to the stories and read the case study](https://cjimenz.github.io/bedtime-story-studio/)

The player streams the full chapters and offers a separate MP3 download for each episode.

## Add an episode

1. Put the finished MP3 in `docs/audio/` with a stable filename.
2. Append an object to [`docs/episodes.json`](docs/episodes.json) with a unique `id`, a `label`, a `title`, a whole-number `durationSeconds`, and a `src` such as `audio/chapter-10.mp3`. The player features the newest chapter and displays numbered chapters newest first, followed by special episodes.
3. Commit the MP3 and catalog entry together on `main`. GitHub Pages publishes `main:/docs`.

The catalog is the interface for the generation pipeline. The player loads it at runtime.

## List video editions and rotate the current final

Give each distinct cut a stable `id` in the episode's `videos` array in [the public catalog](docs/episodes.json). Use public-facing labels such as “Storyboard”, “Cinematic”, or “Legacy cut”. A verified public YouTube edition has a canonical `youtubeUrl` (`https://www.youtube.com/watch?v=VIDEO_ID`), the exact public `youtubeTitle`, and a UTC `youtubeVerifiedOn` date. Each watch ID appears once in the catalog.

Set `currentFinal` to the ID of the edition to feature. When a verified cinematic cut takes over, change the pointer and leave the earlier storyboard in `videos`. Keep the episode ID and audio metadata. An episode without a selected public YouTube edition has no Current final link.

For an approved Drive cut, add a canonical `driveUrl` in the form `https://drive.google.com/file/d/FILE_ID/view` only after verifying its restrictive permissions. For Drive-only cuts, use a generic stable ID with `availability: "private"` and a neutral `kind`. The player generates the label and opens Drive under the file’s existing permissions. Keep checksums, permission details and internal titles in the private release record.

### Three release receipts

1. **Private Drive.** Confirm that the approved final master opens for its authorized owner. Record the file ID, version, checksum, and access check in the private release record.
2. **YouTube.** Confirm Public visibility in Studio and open the watch page signed out. Match the final cut, chapter number, and title on the [series channel](https://www.youtube.com/@aicoffeeshopdev). Verify that the same watch ID appears once in the [bedtime playlist](https://www.youtube.com/playlist?list=PLHd-1FKKZ91M). Record the watch ID, playlist membership, and verification date.
3. **Pages.** Run `node --test tests/*.test.cjs` before review. After deployment, select the chapter on [Pages](https://cjimenz.github.io/bedtime-story-studio/), open its watch link, and check the audio player and MP3 download. Record the deployed commit and checked page.

Catalog edits are manual and do not upload or publish media. Keep drafts, guessed links, unapproved Drive URLs, and internal records out of the repository. Chapter 18's two existing MP4 editions remain playable and the full storyboard's original release receipt stays in the catalog. Future storyboards use YouTube links.
