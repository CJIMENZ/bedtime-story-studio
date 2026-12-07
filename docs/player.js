"use strict";

const audio = document.querySelector("#audio");
const download = document.querySelector("#download");
const episodeList = document.querySelector("#episodes");
const label = document.querySelector("#current-label");
const title = document.querySelector("#current-title");
const status = document.querySelector("#status");
const videoSection = document.querySelector("#episode-videos");
const currentFinalSection = document.querySelector("#current-final");
const currentFinalLink = document.querySelector("#current-final-link");
const videoList = document.querySelector("#episode-video-list");
const featuredPlay = document.querySelector("#featured-play");
const featuredCover = document.querySelector("#featured-cover");
const featuredNumber = document.querySelector("#featured-number");
const featuredDuration = document.querySelector("#featured-duration");
const collectionCount = document.querySelector("#collection-count");
const releaseAssetUrl = /^https:\/\/github\.com\/CJIMENZ\/bedtime-story-studio\/releases\/download\/[A-Za-z0-9_-][A-Za-z0-9._-]*\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.mp4$/;
const driveFileUrl = /^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{20,}\/view$/;
const youtubeWatchUrl = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/;

function chapterNumber({ id }) {
  return Number(/^chapter-(\d+)$/.exec(id)?.[1] ?? 0);
}

function runtime(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function updatePlayButton() {
  const playing = !audio.paused && !audio.ended;
  featuredPlay.setAttribute("data-playing", String(playing));
  featuredPlay.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${title.textContent}`);
}

function playSelected() {
  const source = audio.src;
  status.textContent = "";
  audio.play().catch((error) => {
    if (error.name !== "AbortError" && audio.src === source) {
      status.textContent = "Playback couldn’t start. Try Play again or download the MP3.";
    }
  });
}

featuredPlay.addEventListener("click", () => {
  if (audio.paused || audio.ended) playSelected();
  else audio.pause();
});
for (const event of ["play", "pause", "ended", "emptied"]) {
  audio.addEventListener(event, updatePlayButton);
}
audio.addEventListener("play", () => {
  videoList.querySelectorAll("video").forEach((video) => video.pause());
});
videoSection.addEventListener("toggle", () => {
  if (!videoSection.open) videoList.querySelectorAll("video").forEach((video) => video.pause());
});

function matchesUrl(value, pattern) {
  return typeof value === "string" && pattern.exec(value)?.[0] === value;
}

function videoLink(text, href) {
  const link = document.createElement("a");
  link.textContent = text;
  link.href = href;
  return link;
}

function videoPlayer(edition, mp4Url) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Play here";
  summary.setAttribute("aria-label", `Play here: ${edition}`);
  const video = document.createElement("video");
  video.controls = true;
  video.playsInline = true;
  video.preload = "none";
  video.setAttribute("aria-label", edition);
  details.append(summary, video);
  details.addEventListener("toggle", () => {
    if (details.open) {
      if (!video.hasAttribute("src")) video.src = mp4Url;
    } else {
      video.pause();
    }
  });
  video.addEventListener("play", () => {
    audio.pause();
    videoList.querySelectorAll("video").forEach((other) => {
      if (other !== video) other.pause();
    });
  });
  return details;
}

const privateLabels = new Map([
  ["storyboard", "Storyboard"],
  ["cinematic", "Cinematic"],
  ["legacy", "Legacy cut"],
  ["review", "Review cut"],
  ["screening", "Screening cut"],
  ["preview", "Preview cut"],
]);

function driveAction(label, url, position, accessibleLabel = label) {
  const action = document.createElement("div");
  action.className = "episode-video-links";
  const note = document.createElement("small");
  note.id = `version-drive-access-${position}`;
  note.textContent = "Drive access required";
  const link = videoLink(label, url);
  link.setAttribute("aria-label", accessibleLabel);
  link.setAttribute("aria-describedby", note.id);
  action.append(link, note);
  return action;
}

function videoEditions(episode) {
  const editions = new Map();
  for (const entry of Array.isArray(episode.videos) ? episode.videos : []) {
    if (typeof entry?.id !== "string" || !entry.id.trim() || editions.has(entry.id)) continue;
    const driveUrl = matchesUrl(entry.driveUrl, driveFileUrl) ? entry.driveUrl : null;
    if (entry.availability === "private") {
      const label = privateLabels.get(entry.kind);
      if (label && driveUrl) editions.set(entry.id, { id: entry.id, label, private: true, driveUrl });
      continue;
    }
    if (entry.availability !== undefined && entry.availability !== "public") continue;
    if (typeof entry.label !== "string" || !entry.label.trim()) continue;
    const mp4Url = matchesUrl(entry.mp4Url, releaseAssetUrl) ? entry.mp4Url : null;
    const youtubeUrl = matchesUrl(entry.youtubeUrl, youtubeWatchUrl) ? entry.youtubeUrl : null;
    if (mp4Url || youtubeUrl) editions.set(entry.id, { id: entry.id, label: entry.label, mp4Url, youtubeUrl, driveUrl });
  }
  return editions;
}

function showVideos(episode) {
  videoList.querySelectorAll("video").forEach((video) => video.pause());
  videoSection.open = false;
  videoList.replaceChildren();
  const editions = videoEditions(episode);
  const candidate = editions.get(episode.currentFinal);
  const current = candidate?.youtubeUrl ? candidate : null;
  currentFinalSection.hidden = !current;
  currentFinalLink.removeAttribute("href");
  currentFinalLink.textContent = "";
  if (current) {
    currentFinalLink.href = current.youtubeUrl;
    currentFinalLink.textContent = `Watch ${current.label} on YouTube`;
  }

  const seenUrls = new Set(current ? [current.youtubeUrl] : []);
  for (const entry of editions.values()) {
    const item = document.createElement("li");
    const links = document.createElement("div");
    links.className = "episode-video-links";
    if (entry.private) {
      if (seenUrls.has(entry.driveUrl)) continue;
      seenUrls.add(entry.driveUrl);
      item.append(driveAction(`${entry.label} · Open in Drive`, entry.driveUrl, videoList.childElementCount));
    } else {
      if (entry.mp4Url && !seenUrls.has(entry.mp4Url)) {
        seenUrls.add(entry.mp4Url);
        links.append(videoLink(`${entry.label} (MP4)`, entry.mp4Url));
        item.append(videoPlayer(entry.label, entry.mp4Url));
      }
      if (entry.youtubeUrl && !seenUrls.has(entry.youtubeUrl)) {
        seenUrls.add(entry.youtubeUrl);
        links.append(videoLink(`Watch ${entry.label} on YouTube`, entry.youtubeUrl));
      }
      if (entry === current) {
        const note = document.createElement("span");
        note.textContent = `${entry.label} · Current final`;
        links.prepend(note);
      }
      if (entry.driveUrl && !seenUrls.has(entry.driveUrl)) {
        seenUrls.add(entry.driveUrl);
        item.append(driveAction("Open in Drive", entry.driveUrl, videoList.childElementCount,
          `Open ${entry.label} in Drive`));
      }
      if (!links.childElementCount && !item.childElementCount) continue;
      if (links.childElementCount) item.prepend(links);
    }
    videoList.append(item);
  }
  videoSection.hidden = !videoList.childElementCount;
}

function showEpisode(episode, button, play) {
  episodeList.querySelector("[aria-current]")?.removeAttribute("aria-current");
  button.setAttribute("aria-current", "true");
  label.textContent = episode.label;
  title.textContent = episode.title;
  featuredCover.setAttribute("data-scene", String(chapterNumber(episode) % 5));
  featuredNumber.textContent = chapterNumber(episode) ? String(chapterNumber(episode)).padStart(2, "0") : "★";
  featuredDuration.textContent = runtime(episode.durationSeconds);
  featuredPlay.disabled = false;
  audio.setAttribute("aria-label", episode.title);
  status.textContent = "";
  const source = new URL(episode.src, document.baseURI).href;
  if (audio.src !== source) audio.src = source;
  download.href = source;
  download.download = episode.id + ".mp3";
  download.hidden = false;
  showVideos(episode);
  updatePlayButton();
  if (play) playSelected();
}

audio.addEventListener("error", () => {
  status.textContent = "This recording couldn’t load. Try downloading the MP3.";
});

async function loadEpisodes() {
  const response = await fetch("episodes.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Catalog request failed");
  const episodes = await response.json();
  // Newest numbered chapter first; keep specials after the regular series.
  episodes.sort((a, b) => chapterNumber(b) - chapterNumber(a));
  collectionCount.textContent = `${episodes.length} ${episodes.length === 1 ? "story" : "stories"} · Newest first`;
  if (!episodes.length) {
    status.textContent = "The first story is on its way. Check back soon.";
    return;
  }
  episodes.forEach((episode, index) => {
    const item = document.createElement("li");
    item.className = "story-card";
    const button = document.createElement("button");
    button.className = "episode";
    button.type = "button";
    button.setAttribute("aria-label", `Listen to ${episode.label}: ${episode.title}, ${Math.floor(episode.durationSeconds / 60)} minutes ${episode.durationSeconds % 60} seconds`);
    const poster = document.createElement("span");
    poster.className = "poster cover";
    poster.setAttribute("data-scene", String(chapterNumber(episode) % 5));
    poster.setAttribute("aria-hidden", "true");
    for (const decoration of ["stars", "moon", "hills"]) {
      const layer = document.createElement("span");
      layer.className = `cover-${decoration}`;
      poster.append(layer);
    }
    const number = document.createElement("span");
    number.className = "cover-number";
    number.textContent = chapterNumber(episode) ? String(chapterNumber(episode)).padStart(2, "0") : "★";
    poster.append(number);
    const currentVideo = videoEditions(episode).get(episode.currentFinal);
    if (currentVideo?.youtubeUrl) {
      const image = document.createElement("img");
      const watchId = new URL(currentVideo.youtubeUrl).searchParams.get("v");
      image.src = `https://i.ytimg.com/vi/${watchId}/hqdefault.jpg`;
      image.alt = "";
      image.width = 480;
      image.height = 360;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      // The chapter cover remains usable if a remote thumbnail is unavailable.
      image.addEventListener("error", () => image.remove());
      poster.append(image);
    }
    const play = document.createElement("span");
    play.className = "play";
    const duration = document.createElement("span");
    duration.className = "duration";
    duration.textContent = runtime(episode.durationSeconds);
    poster.append(play, duration);
    const copy = document.createElement("span");
    copy.className = "story-copy";
    const kind = document.createElement("small");
    kind.className = "story-label";
    kind.textContent = episode.label;
    const name = document.createElement("strong");
    name.className = "story-title";
    name.textContent = episode.title;
    const action = document.createElement("span");
    action.className = "story-action";
    action.textContent = "Listen to the story";
    copy.append(kind, name, action);
    button.append(poster, copy);
    button.addEventListener("click", () => {
      showEpisode(episode, button, true);
      // Keep the controls in reach after selecting a story further down the page.
      document.querySelector("#listen").scrollIntoView({ block: "start" });
      featuredPlay.focus({ preventScroll: true });
    });
    item.append(button);
    if (currentVideo?.youtubeUrl) {
      const watch = videoLink(`Watch ${currentVideo.label} on YouTube ↗`, currentVideo.youtubeUrl);
      watch.className = "story-watch";
      item.append(watch);
    }
    episodeList.append(item);
    if (index === 0) showEpisode(episode, button, false);
  });
}

loadEpisodes().catch(() => {
  status.textContent = "The episode list couldn’t load. Refresh this page to try again.";
});
