const assert = require("node:assert/strict");
const { test } = require("node:test");
const catalog = require("../docs/episodes.json");

const releaseBase = "https://github.com/CJIMENZ/bedtime-story-studio/releases/download/chapter-18-videos/";
const legacyAssets = new Map([
  ["illustrated-storybook", releaseBase + "The.Clockwork.Cloud.Factory.-.Full.Storybook.mp4"],
  ["blender-story-reel", releaseBase + "The.Clockwork.Cloud.Factory.-.Blender.Story.Reel.mp4"],
]);

function checkCatalog(episodes) {
  const videoIds = new Set();
  const episodeIds = new Set();
  for (const episode of episodes) {
    assert.ok(!episodeIds.has(episode.id), "duplicate episode ID");
    episodeIds.add(episode.id);
    const editions = new Set();
    const publicWatchIds = new Set();
    for (const video of episode.videos ?? []) {
      assert.ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(video.id ?? "") && !editions.has(video.id), "invalid or duplicate edition");
      editions.add(video.id);
      if (video.availability === "private") {
        assert.deepEqual(Object.keys(video).sort(), ["availability", "id", "kind"], "private entries contain neutral metadata only");
        assert.ok(["storyboard", "cinematic", "legacy"].includes(video.kind), "invalid private edition kind");
        continue;
      }
      assert.ok(video.availability === undefined || video.availability === "public", "invalid availability");
      assert.ok(typeof video.label === "string" && video.label.trim(), "missing public edition label");
      const legacyUrl = episode.id === "chapter-18" && legacyAssets.get(video.id);
      if (legacyUrl) {
        assert.equal(video.mp4Url, legacyUrl, "existing MP4 edition changed");
        assert.ok(!Object.hasOwn(video, "youtubeUrl"), "unexpected link on historical edition");
        continue;
      }
      assert.ok(!Object.hasOwn(video, "mp4Url"), "new video must use YouTube only");

      const watch = /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/.exec(video.youtubeUrl);
      assert.ok(watch && watch[0] === video.youtubeUrl, "use a canonical YouTube watch URL");
      assert.ok(!videoIds.has(watch[1]), "duplicate YouTube video ID");
      videoIds.add(watch[1]);
      publicWatchIds.add(video.id);
      const chapter = /^chapter-(\d+)$/.exec(episode.id);
      assert.ok(chapter, "storybook requires a numbered chapter");
      const titlePrefix = `Chapter ${Number(chapter[1])}: ${episode.title} | `;
      assert.ok(video.youtubeTitle?.startsWith(titlePrefix) &&
        video.youtubeTitle.slice(titlePrefix.length).trim(), `YouTube title must start with ${titlePrefix}`);
      if (video.id === "full-storyboard") {
        assert.equal(video.youtubeTitle, titlePrefix + "Full Storyboard");
      }
      assert.match(video.youtubeVerifiedOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(new Date(video.youtubeVerifiedOn).toISOString().slice(0, 10), video.youtubeVerifiedOn);
    }
    if (episode.currentFinal !== undefined) {
      assert.ok(publicWatchIds.has(episode.currentFinal), "currentFinal must identify a public YouTube edition");
    }
  }
}

test("catalog preserves Chapter 18’s public links and leaves Chapter 19 without a release", () => {
  checkCatalog(catalog);
  const { videos, currentFinal } = catalog.find(episode => episode.id === "chapter-18");
  assert.equal(currentFinal, "full-storyboard");
  const chapter19 = catalog.find(episode => episode.id === "chapter-19");
  assert.equal(chapter19.currentFinal, undefined);
  assert.equal(chapter19.videos, undefined);
  assert.deepEqual(videos.map(video => video.id), [...legacyAssets.keys(), "full-storyboard"]);
  const storyboard = videos.at(-1);
  assert.equal(storyboard.youtubeUrl, "https://www.youtube.com/watch?v=ar7j20IxAno");
  assert.equal(storyboard.release.sha256, "70da7185127ec9c28f438b6cf556f3beacb9164939fd70dae574fd358bdbd55d");
});

test("future chapter mapping rejects duplicate IDs, private URLs, MP4s and title mismatches", () => {
  const episode = { id: "chapter-99", title: "Synthetic Story" };
  const storyboard = {
    id: "full-storyboard",
    label: "Storyboard edition",
    youtubeUrl: "https://www.youtube.com/watch?v=fixture0001",
    youtubeTitle: "Chapter 99: Synthetic Story | Full Storyboard",
    youtubeVerifiedOn: "2026-12-06",
  };
  const withVideo = (changes = {}) => [...catalog, { ...episode, videos: [{ ...storyboard, ...changes }] }];
  assert.doesNotThrow(() => checkCatalog(withVideo()));
  assert.throws(() => checkCatalog(withVideo({ youtubeUrl: "https://www.youtube.com/watch?v=ar7j20IxAno" })), /duplicate YouTube/);
  for (const youtubeUrl of ["https://drive.google.com/file/d/private", "https://www.youtube.com/watch?v=fixture0001&autoplay=1"]) {
    assert.throws(() => checkCatalog(withVideo({ youtubeUrl })), /canonical YouTube/);
  }
  assert.throws(() => checkCatalog(withVideo({ mp4Url: releaseBase + "duplicate.mp4" })), /YouTube only/);
  assert.throws(() => checkCatalog(withVideo({ youtubeTitle: "Wrong chapter" })), /Synthetic Story/);
});

test("a private edition cannot supply a URL or arbitrary label", () => {
  const privateCut = { id: "offline-legacy", kind: "legacy", availability: "private" };
  const episode = { id: "chapter-99", videos: [privateCut] };
  assert.doesNotThrow(() => checkCatalog([episode]));
  assert.throws(() => checkCatalog([{ ...episode, currentFinal: privateCut.id }]), /public YouTube/);
  assert.throws(() => checkCatalog([{ ...episode, videos: [{ ...privateCut, youtubeUrl: "private-fixture" }] }]), /neutral metadata/);
});
