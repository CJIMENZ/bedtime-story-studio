const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const docs = path.join(__dirname, "../docs");
const stories = JSON.parse(fs.readFileSync(path.join(docs, "episodes.json"), "utf8"));

test("every story is complete and its files exist", () => {
  assert.ok(stories.length);
  assert.equal(new Set(stories.map(s => s.id)).size, stories.length);
  for (const s of stories) {
    for (const key of ["id", "label", "title", "src"]) assert.ok(s[key]?.trim(), `${s.id} ${key}`);
    assert.ok(Number.isSafeInteger(s.durationSeconds) && s.durationSeconds > 0);
    for (const file of [s.src, s.art].filter(Boolean)) assert.ok(fs.statSync(path.join(docs, file)).size > 10000, file);
    if (s.film) assert.match(s.film.youtubeUrl, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/);
  }
});

test("nothing outside the catalog is published", () => {
  const listed = key => stories.map(s => s[key]).filter(Boolean).map(f => path.basename(f)).sort();
  assert.deepEqual(fs.readdirSync(path.join(docs, "audio")).filter(f => f.endsWith(".mp3")).sort(), listed("src"));
  assert.deepEqual(fs.readdirSync(path.join(docs, "art")).sort(), listed("art"));
});

test("chapter numbers named on the page are in the catalog or coming next", () => {
  const html = fs.readFileSync(path.join(docs, "index.html"), "utf8");
  const next = /class="card next" id="([^"]+)"/.exec(html)[1];
  for (const [id] of html.matchAll(/chapter-\d+/g)) assert.ok(id === next || stories.some(s => s.id === id), id);
});
