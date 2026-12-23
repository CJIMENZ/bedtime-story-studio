# Mateo's Bedtime Stories

[Watch or listen to the stories](https://cjimenz.github.io/bedtime-story-studio/)

A small static site: `docs/` is published by GitHub Pages. Each story has a picture, a film on YouTube and a recording to listen to.

## Add a story

1. Put the finished recording in `docs/audio/` and a 1600x900 picture in `docs/art/`.
2. Add the story to `docs/episodes.json`: `id`, `label`, `title`, `description`, `art`, `durationSeconds` and `src`. Add `film` (`youtubeUrl`, `durationSeconds`, `verifiedOn`) once the film is public and plays when signed out.
3. Move the "Coming next" card in `docs/index.html` on to the next story.
4. Run `node --test tests/*.test.cjs`, then look at the page locally before publishing.

The page shows stories in catalog order. A link to a story that isn't in the catalog opens a short "This chapter is resting" note.
