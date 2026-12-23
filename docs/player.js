"use strict";
const $ = id => document.getElementById(id);
const youtubeWatchUrl = /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/;
const time = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const minutes = s => Math.round(s / 60) + " min";
const watchId = story => youtubeWatchUrl.exec(story.film?.youtubeUrl ?? "")?.[1] ?? null;

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/* One full-screen player for both ways to enjoy a story: the film, or the recording. */
const theatre = $("theatre");
const audio = new Audio();
audio.preload = "none";
let current = null;
let seeking = false;

function stop() {
  audio.pause();
  $("t-screen").replaceChildren(); // removing the frame also stops YouTube
}

function open(story, mode) {
  stop();
  const film = mode === "watch";
  if (current !== story) {
    audio.src = story.src;
    $("t-seek").max = story.durationSeconds;
    $("t-end").textContent = time(story.durationSeconds);
  }
  current = story;
  $("t-title").textContent = story.title;
  $("t-note").textContent = "";
  $("t-screen").hidden = !film;
  $("t-audio").hidden = film;
  $("t-switch").textContent = film ? "Listen instead" : "Watch instead";
  $("t-switch").hidden = !film && !watchId(story);
  $("t-switch").onclick = () => open(story, film ? "listen" : "watch");
  $("t-link").textContent = film ? "Open on YouTube" : "Save the recording";
  $("t-link").href = film ? story.film.youtubeUrl : story.src;
  $("t-link").toggleAttribute("download", !film);
  if (film) {
    const frame = make("iframe");
    frame.title = story.label + ": " + story.title;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.src = `https://www.youtube.com/embed/${watchId(story)}?autoplay=1&playsinline=1&rel=0`;
    $("t-screen").append(frame);
  } else {
    $("t-art").hidden = !story.art;
    if (story.art) $("t-art").src = story.art;
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: story.title, artist: "Mateo’s Bedtime Stories",
        artwork: story.art ? [{ src: new URL(story.art, document.baseURI).href }] : [],
      });
    }
    play();
  }
  if (!theatre.open) theatre.showModal();
}

function play() {
  audio.play().catch(error => {
    if (error.name !== "AbortError") $("t-note").textContent = "Tap the big button to start.";
  });
}

function showProgress() {
  const at = Math.floor(audio.currentTime);
  if (!seeking) $("t-seek").value = at;
  $("t-seek").setAttribute("aria-valuetext", time(at));
  $("t-now").textContent = time(at);
}

$("t-play").addEventListener("click", () => audio.paused ? play() : audio.pause());
$("t-back").addEventListener("click", () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
$("t-fwd").addEventListener("click", () => { audio.currentTime = Math.min(current.durationSeconds, audio.currentTime + 15); });
$("t-seek").addEventListener("input", () => { seeking = true; $("t-now").textContent = time($("t-seek").value); });
$("t-seek").addEventListener("change", () => { seeking = false; audio.currentTime = Number($("t-seek").value); });
$("t-close").addEventListener("click", () => theatre.close());
theatre.addEventListener("close", stop);
audio.addEventListener("timeupdate", showProgress);
audio.addEventListener("seeked", showProgress);
for (const event of ["play", "pause", "ended"]) {
  audio.addEventListener(event, () => {
    const on = !audio.paused && !audio.ended;
    $("t-play").classList.toggle("on", on);
    $("t-play").setAttribute("aria-label", on ? "Pause" : "Play");
    $("t-note").textContent = audio.ended ? "The end. Goodnight." : "";
  });
}
audio.addEventListener("error", () => { $("t-note").textContent = "This recording didn’t load. Close it and try again."; });

function card(story) {
  const item = make("li", "card");
  item.id = story.id;
  const film = watchId(story);
  const art = make("button", "art");
  art.setAttribute("aria-label", `${film ? "Watch" : "Listen to"} ${story.label}: ${story.title}`);
  if (story.art) {
    const image = make("img");
    image.width = 1600;
    image.height = 900;
    image.loading = "lazy";
    image.decoding = "async";
    image.src = story.art;
    image.alt = "";
    art.append(image);
  }
  art.append(make("span", "play"));
  art.addEventListener("click", () => open(story, film ? "watch" : "listen"));
  const copy = make("div", "copy");
  copy.append(make("p", "tag", story.label), make("h2", "", story.title));
  if (story.description) copy.append(make("p", "about", story.description));
  const two = make("div", "two");
  for (const [mode, word, seconds] of [["watch", "Watch", film && story.film.durationSeconds], ["listen", "Listen", story.durationSeconds]]) {
    if (!seconds) continue;
    const button = make("button", "", word + " ");
    button.append(make("small", "", minutes(seconds)));
    button.setAttribute("aria-label", `${word}: ${story.title}, ${minutes(seconds)}`);
    button.addEventListener("click", () => open(story, mode));
    two.append(button);
  }
  copy.append(two);
  item.append(art, copy);
  return item;
}

function showTonight(story) {
  $("tonight-art").src = story.art || "";
  $("tonight-art").hidden = !story.art;
  $("tonight-label").textContent = `Tonight’s story · ${story.label}`;
  $("tonight-title").textContent = story.title;
  $("tonight-text").textContent = story.description || "";
  $("tonight-watch").textContent = "▶\uFE0E Watch";
  $("tonight-watch").hidden = !watchId(story);
  $("tonight-watch").onclick = () => open(story, "watch");
  $("tonight-listen").textContent = "Listen";
  $("tonight-listen").onclick = () => open(story, "listen");
  $("tonight").hidden = false;
}

/* Saved links: a story that is here is shown; any other story link gets a gentle note. */
function followLink() {
  const id = decodeURIComponent(location.hash.slice(1));
  document.querySelector(".card.here")?.classList.remove("here");
  if (!id) return;
  const target = $(id);
  if (!target) {
    if (!$("resting").open) $("resting").showModal();
    return;
  }
  target.scrollIntoView();
  if (target.classList.contains("card")) target.classList.add("here");
}
$("r-go").addEventListener("click", () => $("resting").close());
$("resting").addEventListener("close", () => {
  history.replaceState(null, "", location.pathname);
  $("stories").scrollIntoView();
});

async function load() {
  const response = await fetch("episodes.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Catalog request failed");
  const stories = await response.json();
  const next = document.querySelector(".card.next");
  if (stories.some(story => story.id === next.id)) next.remove();
  $("episodes").prepend(...stories.map(card));
  // A different story each night, in order.
  const night = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  showTonight(stories[night % stories.length]);
  followLink();
  addEventListener("hashchange", followLink);
}
load().catch(() => { $("status").textContent = "The stories didn’t load. Refresh the page to try again."; });
