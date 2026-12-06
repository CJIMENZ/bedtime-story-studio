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

const privateLabels = new Map([
  ["storyboard", "Storyboard"],
  ["cinematic", "Cinematic"],
  ["legacy", "Legacy cut"],
]);

const privateIndexUrl = "https://docs.google.com/document/d/1ppw18CkCLZhEx5ikhCrNZLcL5MxcMcrYUl_VcL0-PDY/edit";
// Heading IDs from the restricted footage index. Catalog entries cannot set destinations.
const privateIndexHeadings = new Map([
  ["chapter-01", "h.t4rcj2uaetsn"],
  ["chapter-02", "h.r95gt7o4y9th"],
  ["chapter-03", "h.sf3svms12x21"],
  ["chapter-04", "h.uxx9k9v63t6f"],
  ["chapter-05", "h.h78zist921o5"],
  ["chapter-06", "h.hskpbhjf2gjw"],
  ["chapter-07", "h.ncjywcbcnxyu"],
  ["chapter-08", "h.eowmxx9z1kp6"],
  ["chapter-09", "h.yktfvjslqnt"],
  ["chapter-10", "h.x985vx4ofzgk"],
  ["chapter-11", "h.xcybcaaw2ijy"],
  ["chapter-12", "h.bu5q4sin7mc3"],
  ["chapter-13", "h.sbxi48be5syt"],
  ["chapter-14", "h.dt4ss3bruyp0"],
  ["chapter-15", "h.qz03h1qm8ejj"],
  ["chapter-16", "h.qrm4gtefjjc2"],
  ["chapter-17", "h.q45bcn4gjndx"],
  ["chapter-18", "h.g365ymufqf7p"],
  ["chapter-19", "h.yhfuzjxjizn2"],
  ["chapter-20", "h.tsjugvysp1e1"],
]);

function privateVersion(edition, chapterId, position) {
  const heading = privateIndexHeadings.get(chapterId);
  const href = heading ? `${privateIndexUrl}#heading=${heading}` : privateIndexUrl;
  const note = document.createElement("small");
  note.id = `private-version-sign-in-${position}`;
  note.textContent = "Google sign-in required";
  const link = videoLink(`${edition} · Private archive`, href);
  link.setAttribute("aria-describedby", note.id);
  return [link, note];
}

function videoEditions(episode) {
  const editions = new Map();
  for (const entry of Array.isArray(episode.videos) ? episode.videos : []) {
    if (typeof entry?.id !== "string" || !entry.id.trim() || editions.has(entry.id)) continue;
    if (entry.availability === "private") {
      const label = privateLabels.get(entry.kind);
      if (label) editions.set(entry.id, { id: entry.id, label, private: true });
      continue;
    }
    if (entry.availability !== undefined && entry.availability !== "public") continue;
    if (typeof entry.label !== "string" || !entry.label.trim()) continue;
    const mp4Url = matchesUrl(entry.mp4Url, releaseAssetUrl) ? entry.mp4Url : null;
    const youtubeUrl = matchesUrl(entry.youtubeUrl, youtubeWatchUrl) ? entry.youtubeUrl : null;
    if (mp4Url || youtubeUrl) editions.set(entry.id, { id: entry.id, label: entry.label, mp4Url, youtubeUrl });
  }
  return editions;
}

function showVideos(episode) {
  videoList.querySelectorAll("video").forEach((video) => video.pause());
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
      links.append(...privateVersion(entry.label, episode.id, videoList.childElementCount));
      item.append(links);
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
      if (!links.childElementCount) continue;
      item.prepend(links);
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
