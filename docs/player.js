"use strict";

const audio = document.querySelector("#audio");
const download = document.querySelector("#download");
const episodeList = document.querySelector("#episodes");
const label = document.querySelector("#current-label");
const title = document.querySelector("#current-title");
const status = document.querySelector("#status");
const videoSection = document.querySelector("#episode-videos");
const videoHeading = document.querySelector("#episode-videos-heading");
const videoList = document.querySelector("#episode-video-list");
const releaseAssetUrl = /^https:\/\/github\.com\/CJIMENZ\/bedtime-story-studio\/releases\/download\/[A-Za-z0-9_-][A-Za-z0-9._-]*\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.mp4$/;
const youtubeWatchUrl = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/;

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
    videoList.querySelectorAll("video").forEach((other) => {
      if (other !== video) other.pause();
    });
  });
  return details;
}

function showVideos(episode) {
  videoList.querySelectorAll("video").forEach((video) => video.pause());
  videoList.replaceChildren();
  if (Array.isArray(episode.videos)) {
    for (const entry of episode.videos) {
      if (typeof entry?.label !== "string" || !entry.label.trim()) continue;
      const { label: edition, mp4Url, youtubeUrl } = entry;
      const item = document.createElement("li");
      const links = document.createElement("div");
      links.className = "episode-video-links";
      if (matchesUrl(mp4Url, releaseAssetUrl)) {
        links.append(videoLink(`${edition} (MP4)`, mp4Url));
        item.append(videoPlayer(edition, mp4Url));
      }
      if (matchesUrl(youtubeUrl, youtubeWatchUrl)) {
        links.append(videoLink(`Watch ${edition} on YouTube`, youtubeUrl));
      }
      if (!links.childElementCount) continue;
      item.prepend(links);
      videoList.append(item);
    }
  }
  videoHeading.textContent = `${episode.label} videos`;
  videoSection.hidden = !videoList.childElementCount;
}

function showEpisode(episode, button, play) {
  episodeList.querySelector("[aria-current]")?.removeAttribute("aria-current");
  button.setAttribute("aria-current", "true");
  label.textContent = episode.label;
  title.textContent = episode.title;
  audio.setAttribute("aria-label", episode.title);
  status.textContent = "";
  const source = new URL(episode.src, document.baseURI).href;
  if (audio.src !== source) audio.src = source;
  download.href = source;
  download.download = episode.id + ".mp3";
  download.hidden = false;
  showVideos(episode);
  if (play) {
    audio.play().catch((error) => {
      if (error.name !== "AbortError" && audio.src === source) {
        status.textContent = "Playback couldn’t start. Try Play again or download the MP3.";
      }
    });
  }
}

audio.addEventListener("error", () => {
  status.textContent = "This recording couldn’t load. Try downloading the MP3.";
});

async function loadEpisodes() {
  const response = await fetch("episodes.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Catalog request failed");
  const episodes = await response.json();
  // Newest numbered chapter first; keep specials after the regular series.
  const chapterNumber = ({ id }) => Number(/^chapter-(\d+)$/.exec(id)?.[1] ?? 0);
  episodes.sort((a, b) => chapterNumber(b) - chapterNumber(a));
  episodes.forEach((episode, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "episode";
    button.type = "button";
    const kind = document.createElement("small");
    kind.textContent = episode.label;
    const name = document.createElement("strong");
    name.textContent = episode.title;
    const duration = document.createElement("span");
    duration.className = "duration";
    duration.textContent = Math.floor(episode.durationSeconds / 60) + ":" +
      String(episode.durationSeconds % 60).padStart(2, "0");
    button.append(kind, name, duration);
    button.addEventListener("click", () => showEpisode(episode, button, true));
    item.append(button);
    episodeList.append(item);
    if (index === 0) showEpisode(episode, button, false);
  });
}

loadEpisodes().catch(() => {
  status.textContent = "The episode list couldn’t load. Refresh this page to try again.";
});
