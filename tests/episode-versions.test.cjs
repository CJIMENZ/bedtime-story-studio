const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

// A small DOM/event harness keeps these interaction regressions dependency-free.
class Element {
  constructor(tag, document) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = document;
    this.children = [];
    this.parentElement = null;
    this.attributes = new Map();
    this.listeners = new Map();
    this._text = "";
    this.hidden = false;
    this.paused = true;
    this.ended = false;
    this.loadCalls = 0;
  }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(""); }
  set textContent(value) { this.replaceChildren(); this._text = String(value); }
  get childElementCount() { return this.children.length; }
  append(...elements) {
    for (const child of elements) {
      child.remove();
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...elements) {
    for (const child of this.children) child.parentElement = null;
    this.children = [];
    this._text = "";
    this.append(...elements);
  }
  remove() {
    if (this.parentElement) {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  matches(selector) {
    if (selector === "*") return true;
    if (selector.startsWith(".")) return this.className.split(/\s+/).includes(selector.slice(1));
    if (selector.startsWith("#")) return this.id === selector.slice(1);
    if (selector === "[id]") return this.hasAttribute("id");
    return this.tagName === selector.toUpperCase();
  }
  querySelectorAll(selector) {
    return this.children.flatMap(child => [
      ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, callback) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(callback);
  }
  dispatch(name) {
    for (const callback of this.listeners.get(name) ?? []) callback({ type: name, target: this });
  }
  click() { this.dispatch("click"); }
  focus() { this.ownerDocument.activeElement = this; }
  async play() {
    this.paused = false;
    this.ended = false;
    await Promise.resolve();
    this.dispatch("play");
  }
  pause() {
    if (!this.paused) {
      this.paused = true;
      this.dispatch("pause");
    }
  }
  load() { this.loadCalls += 1; }
}
for (const property of ["id", "src", "href", "download", "title", "className"]) {
  const attribute = property === "className" ? "class" : property;
  Object.defineProperty(Element.prototype, property, {
    get() { return this.getAttribute(attribute) ?? ""; },
    set(value) { this.setAttribute(attribute, value); },
  });
}

function player() {
  const elements = new Map();
  const document = {
    baseURI: "https://example.test/bedtime-story-studio/",
    activeElement: null,
    createElement: tag => new Element(tag, document),
    querySelector: id => elements.get(id) ?? null,
  };
  for (const [id, tag] of [["episodes", "ol"], ["status", "p"], ["collection-count", "p"]]) {
    const element = document.createElement(tag);
    element.id = id;
    elements.set("#" + id, element);
  }
  const context = vm.createContext({ document, URL, fetch: async () => ({ ok: true, json: async () => [] }) });
  vm.runInContext(readFileSync(require.resolve("../docs/player.js"), "utf8"), context);
  return {
    document,
    root: elements.get("#episodes"),
    card(episode) {
      const card = context.createStoryCard(episode);
      elements.get("#episodes").append(card);
      return card;
    },
    editions: episode => context.videoEditions(episode),
    primary: episode => context.primaryEdition(episode),
    embed: edition => context.embedUrl(edition),
  };
}

const chapter = { id: "chapter-99", label: "Chapter 99", title: "Fixture", durationSeconds: 765, src: "audio/chapter-99.mp3" };
const storyboard = { id: "full-storyboard", label: "Storyboard", youtubeUrl: "https://www.youtube.com/watch?v=fixture0001" };
const cinematic = { id: "cinematic", label: "Cinematic", youtubeUrl: "https://www.youtube.com/watch?v=fixture0002" };
const catalog = require("../docs/episodes.json");
// Keep private-player fixtures private when real chapters gain public editions.
function privateEpisode(id) {
  const episode = catalog.find(episode => episode.id === id);
  const edition = episode.videos.find(video => video.driveUrl);
  return {
    ...episode,
    currentFinal: undefined,
    videos: [{ id: "full-storyboard", availability: "private", kind: "storyboard", driveUrl: edition.driveUrl }],
  };
}
const currentSource = card => card.querySelector(".source-actions").querySelector("a");
const editionRows = card => card.querySelectorAll(".edition");
const audioOf = card => card.querySelector("audio");
const launchOf = card => card.querySelector(".story-launch");
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };

function expectAudio(card, episode) {
  const source = new URL(episode.src, "https://example.test/bedtime-story-studio/").href;
  assert.equal(audioOf(card).src, source);
  assert.equal(audioOf(card).preload, "none");
  const download = card.querySelector(".download");
  assert.equal(download.href, source);
  assert.equal(download.download, episode.id + ".mp3");
}

test("YouTube storyboard loads only on click inside its card and can close with focus restored", () => {
  const ui = player();
  const episode = { ...chapter, videos: [storyboard], currentFinal: storyboard.id };
  const card = ui.card(episode);
  const launch = launchOf(card);
  expectAudio(card, episode);
  assert.equal(audioOf(card).paused, true);
  assert.equal(card.querySelectorAll("iframe").length, 0);
  assert.equal(card.querySelectorAll("video").length, 0);
  assert.equal(currentSource(card).href, storyboard.youtubeUrl);

  launch.click();
  const frame = card.querySelector("iframe");
  assert.ok(frame);
  assert.equal(frame.src, "https://www.youtube.com/embed/fixture0001?autoplay=1&playsinline=1&rel=0");
  assert.match(frame.title, /Chapter 99: Fixture.*Storyboard/);
  assert.equal(frame.referrerPolicy, "strict-origin-when-cross-origin");
  assert.equal(frame.allowFullscreen, true);
  assert.equal(launch.hidden, true);
  assert.equal(card.querySelector(".story-screen").hidden, false);
  assert.equal(audioOf(card).paused, true, "opening a video must not also play the chapter MP3");

  card.querySelector(".close-preview").click();
  assert.equal(card.querySelectorAll("iframe").length, 0);
  assert.equal(launch.hidden, false);
  assert.equal(card.querySelector(".story-screen").hidden, true);
  assert.equal(ui.document.activeElement, launch);
});

test("rotating Current final preserves every distinct edition and the exact same MP3", () => {
  const videos = [storyboard, cinematic, { ...cinematic, id: "duplicate" }, storyboard];
  for (const currentFinal of [storyboard.id, cinematic.id]) {
    const ui = player();
    const episode = { ...chapter, videos, currentFinal };
    const card = ui.card(episode);
    const selected = videos.find(video => video.id === currentFinal);
    assert.equal(ui.primary(episode).id, currentFinal);
    assert.equal(currentSource(card).href, selected.youtubeUrl);
    expectAudio(card, episode);
    assert.equal(editionRows(card).length, 2, "duplicate edition IDs and URLs should not create duplicate version rows");
    const links = card.querySelector(".edition-list").querySelectorAll("a");
    assert.deepEqual(links.map(link => link.href).sort(), [storyboard.youtubeUrl, cinematic.youtubeUrl].sort());
    const marked = card.querySelectorAll(".edition-label").filter(label => label.textContent.includes("Current final"));
    assert.equal(marked.length, 1);
    assert.equal(marked[0].textContent, selected.label + " · Current final");
    launchOf(card).click();
    assert.equal(card.querySelector("iframe").src, ui.embed(ui.primary(episode)));
  }
});

test("private Drive previews use neutral labels, preserve canonical fallback links, and have unique access-note IDs", () => {
  const ui = player();
  for (const id of ["chapter-11", "chapter-19"]) {
    const original = privateEpisode(id);
    const [cut] = original.videos;
    // Renderer must ignore accidental private titles/public-video fields as well.
    const privateCut = { ...cut, label: "PRIVATE INTERNAL TITLE", youtubeUrl: storyboard.youtubeUrl };
    const episode = { ...original, videos: [privateCut, { ...privateCut, id: "copy" }], currentFinal: privateCut.id };
    const card = ui.card(episode);
    expectAudio(card, episode);
    assert.equal(ui.primary(episode).label, "Storyboard");
    assert.doesNotMatch(card.textContent, /PRIVATE INTERNAL TITLE|Current final/);
    assert.equal(currentSource(card).href, cut.driveUrl);
    assert.equal(editionRows(card).length, 1);
    assert.equal(card.querySelector(".edition-list").querySelectorAll("a").length, 1);
    assert.equal(card.querySelectorAll("iframe").length, 0);
    for (const link of [currentSource(card), ...card.querySelector(".edition-list").querySelectorAll("a")]) {
      const note = card.querySelector("#" + link.getAttribute("aria-describedby"));
      assert.ok(note, "Drive link must describe its access requirement within the same card");
      assert.equal(note.textContent, "Drive access required");
    }
    launchOf(card).click();
    assert.equal(card.querySelector("iframe").src, cut.driveUrl.replace(/\/view$/, "/preview"));
    assert.equal(currentSource(card).href, cut.driveUrl, "preview URL must not replace the canonical external fallback");
  }
  const ids = ui.root.querySelectorAll("[id]").map(node => node.id);
  assert.equal(new Set(ids).size, ids.length, "cards must not reuse status, title, preview, or Drive access-note IDs");
  assert.equal(ui.root.querySelectorAll("iframe").length, 1, "opening a second Drive preview should unload the first");
});

test("malformed media is rejected while old catalogs and missing current pointers keep usable edition links", () => {
  const ui = player();
  for (const currentFinal of [undefined, "missing"]) {
    const episode = { ...chapter, currentFinal, videos: [cinematic, storyboard] };
    const card = ui.card(episode);
    assert.equal(ui.primary(episode).id, storyboard.id, "storyboard should lead when no public current final is selected");
    assert.equal(editionRows(card).length, 2);
    assert.doesNotMatch(card.textContent, /Current final/);
  }
  for (const youtubeUrl of [storyboard.youtubeUrl + "&autoplay=1", storyboard.youtubeUrl + "\n", "https://www.youtube.com.evil.test/watch?v=fixture0001", "javascript:alert(1)"]) {
    const episode = { ...chapter, currentFinal: storyboard.id, videos: [{ ...storyboard, youtubeUrl }] };
    assert.equal(ui.editions(episode).size, 0);
    assert.equal(ui.primary(episode), null);
    assert.equal(ui.embed({ youtubeUrl }), null);
    const card = ui.card(episode);
    assert.equal(card.querySelectorAll(".episode-videos").length, 0);
    assert.equal(card.querySelectorAll("iframe").length, 0);
  }
  const privateCut = privateEpisode("chapter-19").videos[0];
  for (const driveUrl of [privateCut.driveUrl + "?usp=sharing", privateCut.driveUrl + "\n", privateCut.driveUrl.replace("drive.google.com", "drive.google.com.evil.test")]) {
    assert.equal(ui.editions({ videos: [{ ...privateCut, driveUrl }] }).size, 0);
    assert.equal(ui.embed({ driveUrl }), null);
  }
  assert.equal(ui.editions({ videos: [{ ...privateCut, kind: "unrecognized" }] }).size, 0);
  assert.equal(ui.editions({ videos: [{ ...storyboard, availability: "unrecognized" }] }).size, 0);
  assert.equal(ui.embed({ mp4Url: "https://example.test/unapproved.mp4" }), null);
});

test("starting another card stops previous audio or iframe playback without moving its controls", async () => {
  const ui = player();
  const videoCard = ui.card({ ...chapter, videos: [storyboard] });
  const driveCard = ui.card(privateEpisode("chapter-19"));
  const firstAudioCard = ui.card(catalog.find(episode => episode.id === "chapter-09"));
  const secondAudioCard = ui.card(catalog.find(episode => episode.id === "chapter-20"));
  launchOf(videoCard).click();
  assert.ok(videoCard.querySelector("iframe"));
  launchOf(driveCard).click();
  assert.equal(videoCard.querySelector("iframe"), null);
  assert.equal(launchOf(videoCard).hidden, false);
  assert.ok(driveCard.querySelector("iframe"));

  await audioOf(firstAudioCard).play();
  assert.equal(driveCard.querySelector("iframe"), null);
  assert.equal(audioOf(firstAudioCard).paused, false);
  await audioOf(secondAudioCard).play();
  assert.equal(audioOf(firstAudioCard).paused, true);
  assert.equal(audioOf(secondAudioCard).paused, false);
  assert.equal(audioOf(firstAudioCard).parentElement, firstAudioCard.querySelector(".story-copy"));
  assert.equal(audioOf(secondAudioCard).parentElement, secondAudioCard.querySelector(".story-copy"));

  launchOf(firstAudioCard).click();
  await tick();
  assert.equal(audioOf(firstAudioCard).paused, false);
  assert.equal(audioOf(secondAudioCard).paused, true);
  assert.match(launchOf(firstAudioCard).getAttribute("aria-label"), /^Pause audio:/);
  launchOf(firstAudioCard).click();
  assert.equal(audioOf(firstAudioCard).paused, true);
  assert.match(launchOf(firstAudioCard).getAttribute("aria-label"), /^Play audio:/);
});

test("Chapter 18 keeps all five editions and creates legacy MP4 players only on request, then cleans them up", async () => {
  const ui = player();
  const episode = catalog.find(entry => entry.id === "chapter-18");
  const card = ui.card(episode);
  expectAudio(card, episode);
  assert.equal(editionRows(card).length, 5);
  assert.equal(card.querySelectorAll("video").length, 0);
  const mp4Editions = episode.videos.filter(edition => edition.mp4Url);
  const links = card.querySelector(".edition-list").querySelectorAll("a").map(link => link.href);
  for (const edition of mp4Editions) assert.ok(links.includes(edition.mp4Url));

  const first = mp4Editions[0];
  const firstButton = card.querySelectorAll(".edition-play").find(button => button.getAttribute("aria-label").includes(first.label));
  firstButton.click();
  const video = card.querySelector("video");
  assert.equal(video.src, first.mp4Url);
  assert.equal(video.preload, "none");
  assert.equal(video.controls, true);
  assert.equal(video.playsInline, true);
  assert.equal(card.querySelectorAll("iframe").length, 0);
  await video.play();
  assert.equal(audioOf(card).paused, true);
  assert.equal(card.querySelector("video"), video, "playing the active MP4 must not close itself");
  card.querySelector(".close-preview").click();
  assert.equal(video.paused, true);
  assert.equal(video.getAttribute("src"), null);
  assert.equal(video.loadCalls, 1);
  assert.equal(video.parentElement, null);
  assert.equal(currentSource(card).href, "https://www.youtube.com/watch?v=ar7j20IxAno");

  const second = mp4Editions[1];
  card.querySelectorAll(".edition-play").find(button => button.getAttribute("aria-label").includes(second.label)).click();
  const nextVideo = card.querySelector("video");
  assert.equal(nextVideo.src, second.mp4Url);
  await nextVideo.play();
  await audioOf(card).play();
  assert.equal(nextVideo.paused, true);
  assert.equal(nextVideo.getAttribute("src"), null);
  assert.equal(nextVideo.loadCalls, 1);
  assert.equal(card.querySelector("video"), null);
  assert.equal(audioOf(card).paused, false);
  for (const file of ["index.html", "player.js", "episodes.json"]) {
    assert.doesNotMatch(readFileSync(require.resolve("../docs/" + file), "utf8"), /docs\.google\.com/);
  }
});

test("Twin World can lead a private chapter without displacing a selected public release or the MP3", () => {
  const ui = player();
  const original = privateEpisode("chapter-11");
  const twin = {
    id: "twin-world", kind: "cinematic", availability: "private",
    driveUrl: "https://drive.google.com/file/d/syntheticPrivateFile123/view",
  };
  const episode = { ...original, videos: [...original.videos, twin], videoDurations: { "twin-world": 307 } };
  const card = ui.card(episode);
  expectAudio(card, original);
  assert.equal(ui.primary(episode).label, "Twin World");
  assert.equal(launchOf(card).querySelector(".cover-action").textContent, "Watch Twin World · 5:07");
  assert.equal(editionRows(card).length, 2);
  assert.doesNotMatch(card.textContent, /Current final/);
  assert.equal(currentSource(card).href, twin.driveUrl);
  assert.equal(card.querySelector("iframe"), null);
  launchOf(card).click();
  assert.equal(card.querySelector("iframe").src, twin.driveUrl.replace(/\/view$/, "/preview"));
  editionRows(card)[0].querySelector(".edition-play").click();
  assert.equal(currentSource(card).href, original.videos[0].driveUrl);
  assert.equal(card.querySelectorAll("iframe").length, 1);
  card.querySelector(".close-preview").click();
  assert.equal(currentSource(card).href, twin.driveUrl);
  const published = { ...episode, videos: [twin, storyboard] };
  assert.equal(ui.primary(published).id, storyboard.id);
  assert.equal(ui.primary({ ...published, currentFinal: storyboard.id }).id, storyboard.id);
  assert.equal(ui.primary({ ...episode, videos: [{ ...twin, driveUrl: "not-a-url" }, ...original.videos] }).id, "full-storyboard");
});
