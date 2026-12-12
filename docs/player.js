"use strict";

const episodeList = document.querySelector("#episodes");
const status = document.querySelector("#status");
const collectionCount = document.querySelector("#collection-count");
const nativePlayers = new Set();
let activePreview = null;

const releaseAssetUrl = /^https:\/\/github\.com\/CJIMENZ\/bedtime-story-studio\/releases\/download\/[A-Za-z0-9_-][A-Za-z0-9._-]*\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.mp4$/;
const driveFileUrl = /^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]{20,}\/view$/;
const youtubeWatchUrl = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/;
const privateLabels = new Map([
  ["storyboard", "Storyboard"], ["cinematic", "Cinematic"], ["legacy", "Legacy cut"],
  ["review", "Review cut"], ["screening", "Screening cut"], ["preview", "Preview cut"],
]);

function matchesUrl(value, pattern) {
  return typeof value === "string" && pattern.exec(value)?.[0] === value;
}

function chapterNumber({ id }) {
  return Number(/^chapter-(\d+)$/.exec(id)?.[1] ?? 0);
}

function runtime(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function videoLink(text, href) {
  const link = element("a", "", text);
  link.href = href;
  return link;
}

function videoEditions(episode) {
  const editions = new Map();
  for (const entry of Array.isArray(episode.videos) ? episode.videos : []) {
    if (typeof entry?.id !== "string" || !entry.id.trim() || editions.has(entry.id)) continue;
    const driveUrl = matchesUrl(entry.driveUrl, driveFileUrl) ? entry.driveUrl : null;
    if (entry.availability === "private") {
      const label = entry.id === "twin-world" && entry.kind === "cinematic" ?
        "Twin World" : privateLabels.get(entry.kind);
      if (label && driveUrl) editions.set(entry.id, { id: entry.id, label, kind: entry.kind, private: true, driveUrl });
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

function isStoryboard(edition) {
  return edition.kind === "storyboard" || edition.id === "full-storyboard";
}

function primaryEdition(episode, editions = videoEditions(episode)) {
  const current = editions.get(episode.currentFinal);
  if (current?.youtubeUrl) return current;
  const values = [...editions.values()];
  const twin = editions.get("twin-world");
  if (twin && (!twin.private || values.every(entry => entry.private))) return twin;
  return values.find(isStoryboard) || values.find(entry => entry.youtubeUrl) ||
    values.find(entry => entry.mp4Url) || values[0] || null;
}

function embedUrl(edition) {
  if (matchesUrl(edition.youtubeUrl, youtubeWatchUrl)) {
    const watchId = new URL(edition.youtubeUrl).searchParams.get("v");
    return `https://www.youtube.com/embed/${watchId}?autoplay=1&playsinline=1&rel=0`;
  }
  if (matchesUrl(edition.driveUrl, driveFileUrl) && !edition.mp4Url) {
    return edition.driveUrl.replace(/\/view$/, "/preview");
  }
  return null;
}

function stopOtherMedia(except) {
  for (const player of nativePlayers) {
    if (player !== except) player.pause();
  }
  // Removing a managed iframe stops its cross-origin player as well.
  if (activePreview && activePreview.media !== except) activePreview.close();
}

function createStoryCard(episode) {
  const editions = videoEditions(episode);
  const primary = primaryEdition(episode, editions);
  function editionTime(edition) {
    const seconds = episode.videoDurations?.[edition.id];
    return Number.isSafeInteger(seconds) && seconds > 0 ? " · " + runtime(seconds) : "";
  }
  const hasAudio = typeof episode.src === "string" && episode.src.trim().length > 0;
  const currentFinal = editions.get(episode.currentFinal)?.youtubeUrl ? episode.currentFinal : null;
  const card = element("li", "story-card");
  card.id = episode.id;
  card.setAttribute("aria-labelledby", `${episode.id}-title`);

  const stage = element("div", "poster story-stage");
  const launch = element("button", "story-launch cover");
  launch.type = "button";
  launch.setAttribute("data-scene", String(chapterNumber(episode) % 5));
  launch.setAttribute("aria-label", primary ?
    `Watch ${primary.label}: ${episode.label}, ${episode.title}` :
    `Play audio: ${episode.label}, ${episode.title}`);
  for (const decoration of ["stars", "moon", "hills"]) {
    const layer = element("span", `cover-${decoration}`);
    layer.setAttribute("aria-hidden", "true");
    launch.append(layer);
  }
  const number = element("span", "cover-number", chapterNumber(episode) ? String(chapterNumber(episode)).padStart(2, "0") : "★");
  number.setAttribute("aria-hidden", "true");
  launch.append(number);
  if (primary?.youtubeUrl) {
    const image = element("img");
    const watchId = new URL(primary.youtubeUrl).searchParams.get("v");
    image.src = `https://i.ytimg.com/vi/${watchId}/hqdefault.jpg`;
    image.alt = "";
    image.width = 480;
    image.height = 360;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => image.remove());
    launch.append(image);
  }
  const badge = element("span", "cover-caption", primary ? primary.label : "Audio story");
  const play = element("span", "play");
  play.setAttribute("aria-hidden", "true");
  const action = element("span", "cover-action", primary ? `Watch ${primary.label}${editionTime(primary)}` : "Listen to the story");
  launch.append(badge, play, action);
  const screen = element("div", "story-screen");
  screen.id = `${episode.id}-screen`;
  screen.hidden = true;
  launch.setAttribute("aria-controls", screen.id);
  stage.append(launch, screen);

  const copy = element("div", "story-copy");
  const metadata = element("p", "story-label", episode.label);
  metadata.append(element("span", "audio-runtime", `${runtime(episode.durationSeconds)} ${hasAudio ? "audio" : "video"}`));
  const heading = element("h3", "story-title", episode.title);
  heading.id = `${episode.id}-title`;
  const sourceActions = element("div", "source-actions");
  const closeButton = element("button", "close-preview", "Close video");
  closeButton.type = "button";
  closeButton.hidden = true;
  closeButton.setAttribute("aria-label", `Close video for ${episode.label}`);
  const cardStatus = element("p", "card-status");
  cardStatus.id = `${episode.id}-status`;
  cardStatus.setAttribute("role", "status");

  const audio = hasAudio ? element("audio", "story-audio") : null;
  const audioActions = hasAudio ? element("div", "audio-actions") : null;
  if (audio) {
    audio.controls = true;
    audio.preload = "none";
    audio.src = new URL(episode.src, document.baseURI).href;
    audio.setAttribute("aria-label", `Listen to ${episode.label}: ${episode.title}`);
    audio.setAttribute("aria-describedby", cardStatus.id);
    nativePlayers.add(audio);
    const download = videoLink("Download MP3 ↓", audio.src);
    download.className = "download";
    download.download = episode.id + ".mp3";
    download.setAttribute("aria-label", `Download ${episode.label} MP3`);
    audioActions.append(element("span", "audio-heading", "Listen"), download);
  }

  function showSource(edition) {
    sourceActions.replaceChildren();
    if (!edition) return;
    const href = edition.youtubeUrl || edition.mp4Url || edition.driveUrl;
    const text = edition.youtubeUrl ? "Open on YouTube ↗" : edition.mp4Url ? "Open MP4 ↗" : "Open in Drive ↗";
    const link = videoLink(text, href);
    link.setAttribute("aria-label", `${text.replace(" ↗", "")}: ${episode.label}, ${edition.label}`);
    sourceActions.append(link);
    if (edition.private) {
      const note = element("small", "access-note", "Drive access required");
      note.id = `${episode.id}-preview-access`;
      link.setAttribute("aria-describedby", note.id);
      launch.setAttribute("aria-describedby", note.id);
      sourceActions.append(note);
    } else {
      launch.removeAttribute("aria-describedby");
    }
  }

  let previewMedia = null;
  function closePreview(restoreFocus = false) {
    if (previewMedia?.tagName === "VIDEO") {
      previewMedia.pause();
      nativePlayers.delete(previewMedia);
      previewMedia.removeAttribute("src");
      previewMedia.load();
    }
    screen.replaceChildren();
    screen.hidden = true;
    launch.hidden = false;
    closeButton.hidden = true;
    card.removeAttribute("data-video-open");
    if (activePreview?.card === card) activePreview = null;
    previewMedia = null;
    showSource(primary);
    if (restoreFocus) launch.focus();
  }

  function openPreview(edition) {
    const src = embedUrl(edition);
    if (!src && !matchesUrl(edition.mp4Url, releaseAssetUrl)) return;
    stopOtherMedia();
    cardStatus.textContent = "";
    if (src) {
      previewMedia = element("iframe");
      previewMedia.src = src;
      previewMedia.title = `${episode.label}: ${episode.title} — ${edition.label}`;
      previewMedia.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      previewMedia.allowFullscreen = true;
      previewMedia.referrerPolicy = "strict-origin-when-cross-origin";
    } else {
      previewMedia = element("video");
      previewMedia.controls = true;
      previewMedia.playsInline = true;
      previewMedia.preload = "none";
      previewMedia.src = edition.mp4Url;
      previewMedia.setAttribute("aria-label", `${episode.label}: ${edition.label}`);
      const video = previewMedia;
      nativePlayers.add(video);
      video.addEventListener("play", () => stopOtherMedia(video));
      video.addEventListener("error", () => {
        cardStatus.textContent = "This video couldn’t load here. Try its direct link below.";
      });
    }
    screen.replaceChildren(previewMedia);
    screen.hidden = false;
    launch.hidden = true;
    closeButton.hidden = false;
    card.setAttribute("data-video-open", "true");
    activePreview = { card, media: previewMedia, close: closePreview };
    showSource(edition);
    previewMedia.focus();
  }

  function playAudio() {
    if (!audio) return;
    cardStatus.textContent = "";
    stopOtherMedia(audio);
    audio.play().catch(error => {
      if (error.name !== "AbortError") cardStatus.textContent = "Playback couldn’t start. Try Play again or download the MP3.";
    });
  }
  launch.addEventListener("click", () => {
    if (primary) openPreview(primary);
    else if (audio?.paused || audio?.ended) playAudio();
    else audio?.pause();
  });
  closeButton.addEventListener("click", () => closePreview(true));
  audio?.addEventListener("play", () => {
    stopOtherMedia(audio);
    card.setAttribute("data-audio-playing", "true");
    if (!primary) {
      play.setAttribute("data-playing", "true");
      action.textContent = "Pause the story";
      launch.setAttribute("aria-label", `Pause audio: ${episode.label}, ${episode.title}`);
    }
  });
  for (const event of ["pause", "ended"]) {
    audio?.addEventListener(event, () => {
      card.removeAttribute("data-audio-playing");
      if (!primary) {
        play.removeAttribute("data-playing");
        action.textContent = "Listen to the story";
        launch.setAttribute("aria-label", `Play audio: ${episode.label}, ${episode.title}`);
      }
    });
  }
  audio?.addEventListener("error", () => {
    cardStatus.textContent = "This recording couldn’t load. Try downloading the MP3.";
  });

  showSource(primary);
  copy.append(metadata, heading);
  if (typeof episode.description === "string" && episode.description.trim()) {
    copy.append(element("p", "story-description", episode.description));
  }
  copy.append(sourceActions, closeButton);
  if (audio) copy.append(audioActions, audio);
  copy.append(cardStatus);
  if (editions.size) {
    const versions = element("details", "episode-videos");
    const summary = element("summary", "", editions.size === 1 ? "Video edition & link" : `Video editions (${editions.size})`);
    summary.setAttribute("aria-label", `Video editions for ${episode.label}`);
    const list = element("ul", "edition-list");
    const seenUrls = new Set();
    for (const edition of editions.values()) {
      const mainUrl = edition.youtubeUrl || edition.mp4Url || edition.driveUrl;
      if (seenUrls.has(mainUrl)) continue;
      const item = element("li", "edition");
      const label = element("span", "edition-label", edition.label + editionTime(edition) + (edition.id === currentFinal ? " · Current final" : ""));
      const inline = element("button", "edition-play", "Play here");
      inline.type = "button";
      inline.setAttribute("aria-label", `Play ${edition.label} for ${episode.label} here`);
      inline.addEventListener("click", () => openPreview(edition));
      const links = element("div", "episode-video-links");
      for (const [href, text] of [
        [edition.youtubeUrl, "YouTube ↗"], [edition.mp4Url, "MP4 ↗"], [edition.driveUrl, "Open in Drive ↗"],
      ]) {
        if (!href || seenUrls.has(href)) continue;
        seenUrls.add(href);
        const link = videoLink(text, href);
        link.setAttribute("aria-label", `${text.replace(" ↗", "")}: ${episode.label}, ${edition.label}`);
        links.append(link);
        if (href === edition.driveUrl) {
          const note = element("small", "access-note", "Drive access required");
          note.id = `${episode.id}-version-drive-access-${list.childElementCount}`;
          link.setAttribute("aria-describedby", note.id);
          links.append(note);
        }
      }
      item.append(label, inline, links);
      list.append(item);
    }
    versions.append(summary, list);
    copy.append(versions);
  }
  card.append(stage, copy);
  return card;
}

async function loadEpisodes() {
  const response = await fetch("episodes.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Catalog request failed");
  const catalog = await response.json();
  const specialOnly = episodeList.getAttribute("data-collection") === "special";
  const episodes = catalog.filter(episode => !specialOnly || chapterNumber(episode) === 0);
  episodes.sort((a, b) => chapterNumber(b) - chapterNumber(a));
  const storyboardCount = episodes.filter(episode => [...videoEditions(episode).values()].some(isStoryboard)).length;
  const videoCount = episodes.filter(episode => videoEditions(episode).size > 0).length;
  collectionCount.textContent = specialOnly ?
    `${episodes.length} special ${episodes.length === 1 ? "story" : "stories"} · ${videoCount} ${videoCount === 1 ? "video" : "videos"}` :
    `${episodes.length} stories · ${storyboardCount} storyboards`;
  if (!episodes.length) {
    status.textContent = "The first story is on its way. Check back soon.";
    return;
  }
  for (const episode of episodes) episodeList.append(createStoryCard(episode));
  if (!specialOnly) {
    const latestTwin = episodes.find(episode => videoEditions(episode).has("twin-world"));
    if (latestTwin) document.querySelector(".collection-nav")?.append(
      videoLink(`Twin World · ${latestTwin.label}`, "#" + latestTwin.id)
    );
  }
  // Chapter cards are created after the browser's initial fragment lookup.
  const target = episodes.find(episode => "#" + episode.id === globalThis.location?.hash);
  if (target) document.getElementById(target.id)?.scrollIntoView({ behavior: "instant" });
}

loadEpisodes().catch(() => {
  status.textContent = "The stories couldn’t load. Refresh this page to try again.";
});

