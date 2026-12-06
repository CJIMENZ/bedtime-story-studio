const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.textContent = "";
  }
  append(...elements) { this.children.push(...elements); }
  prepend(...elements) { this.children.unshift(...elements); }
  replaceChildren() { this.children = []; }
  querySelector() { return null; }
  querySelectorAll(tag) {
    return this.children.flatMap(child => [
      ...(child.tag === tag ? [child] : []), ...child.querySelectorAll(tag),
    ]);
  }
  get childElementCount() { return this.children.length; }
  setAttribute(name, value) { this[name] = value; }
  removeAttribute(name) { delete this[name]; }
  addEventListener() {}
}

function player() {
  const elements = new Map();
  const document = {
    baseURI: "https://example.test/bedtime-story-studio/",
    createElement: tag => new Element(tag),
    querySelector(id) {
      if (!elements.has(id)) elements.set(id, new Element(id));
      return elements.get(id);
    },
  };
  const context = vm.createContext({ document, URL, fetch: async () => ({ ok: true, json: async () => [] }) });
  vm.runInContext(readFileSync(require.resolve("../docs/player.js"), "utf8"), context);
  return {
    select(episode) { context.showEpisode(episode, new Element("button"), false); },
    get: id => elements.get("#" + id),
  };
}

const chapter = { id: "chapter-99", label: "Chapter 99", title: "Fixture", src: "audio/chapter-99.mp3" };
const storyboard = { id: "storyboard", label: "Storyboard", youtubeUrl: "https://www.youtube.com/watch?v=fixture0001" };
const cinematic = { id: "cinematic", label: "Cinematic", youtubeUrl: "https://www.youtube.com/watch?v=fixture0002" };

test("rotating Current final keeps both versions and the exact same MP3", () => {
  const ui = player();
  const videos = [storyboard, cinematic, { ...cinematic, id: "duplicate" }, storyboard];
  const episode = { ...chapter, videos };
  ui.select({ ...episode, currentFinal: storyboard.id });
  assert.equal(ui.get("current-final-link").href, storyboard.youtubeUrl);
  const originalAudio = ui.get("audio").src;
  assert.equal(originalAudio, "https://example.test/bedtime-story-studio/audio/chapter-99.mp3");
  const versions = ui.get("episode-video-list");
  assert.deepEqual(versions.querySelectorAll("a").map(link => link.href), [cinematic.youtubeUrl]);

  ui.select({ ...episode, currentFinal: cinematic.id });
  assert.equal(ui.get("current-final-link").href, cinematic.youtubeUrl);
  assert.deepEqual(versions.querySelectorAll("a").map(link => link.href), [storyboard.youtubeUrl]);
  assert.equal(versions.childElementCount, 2);
  assert.equal(ui.get("audio").src, originalAudio);
  assert.equal(ui.get("download").href, originalAudio);
  assert.equal(ui.get("download").download, "chapter-99.mp3");
});

test("a private entry renders only its neutral label and cannot be current", () => {
  const ui = player();
  const privateVideo = {
    ...storyboard, availability: "private", kind: "legacy",
    label: "INTERNAL TITLE", mp4Url: new URL("file/d/synthetic-private-id", "https://drive.google.com/").href,
  };
  ui.select({ ...chapter, videos: [privateVideo], currentFinal: privateVideo.id });
  assert.equal(ui.get("current-final").hidden, true);
  assert.equal(ui.get("current-final-link").href, undefined);
  const versions = ui.get("episode-video-list");
  assert.equal(versions.children[0].textContent, "Legacy cut · Private archive");
  assert.deepEqual(versions.querySelectorAll("a"), []);
  assert.deepEqual(versions.querySelectorAll("video"), []);
});

test("old catalogs keep their version links and malformed or absent currents clear the link", () => {
  const ui = player();
  ui.select({ ...chapter, videos: [storyboard], currentFinal: storyboard.id });
  ui.select({ ...chapter, videos: [storyboard] });
  assert.equal(ui.get("current-final").hidden, true);
  assert.equal(ui.get("current-final-link").href, undefined);
  assert.deepEqual(ui.get("episode-video-list").querySelectorAll("a").map(link => link.href), [storyboard.youtubeUrl]);
  ui.select({
    ...chapter, currentFinal: "storyboard",
    videos: [{ ...storyboard, youtubeUrl: storyboard.youtubeUrl + "&autoplay=1" }],
  });
  assert.equal(ui.get("current-final-link").href, undefined);
  assert.equal(ui.get("episode-videos").hidden, true);
});
