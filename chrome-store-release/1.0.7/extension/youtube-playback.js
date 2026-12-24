"use strict";
(() => {
  // extension/src/shared/lyrics.ts
  var youtubePlaybackPort = "moodshift-youtube-playback";
  function trackKey(value) {
    return value.normalize("NFKD").toLowerCase().replace(new RegExp("\\p{M}", "gu"), "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function youtubeVideoId(url) {
    let id = url.searchParams.get("v");
    if (url.hostname === "www.youtube.com" && url.pathname === "/watch" && id && /^[\w-]{11}$/.test(id)) return id;
  }
  function normalizeSongTitle(value) {
    return value.replace(/\s*[-–—|]\s*(?:YouTube(?: Music)?|Spotify|SoundCloud)\s*$/i, "").replace(/\s*[[(](?:official\s+(?:music\s+video|audio|video|lyric(?:s)?\s+video)|music\s+video|lyric(?:s)?\s+video|lyrics|visuali[sz]er|hd|4k(?:\s+remaster(?:ed)?)?)[\])]\s*/gi, " ").replace(/\s+[-–—|]\s+(?:official\s+(?:music\s+video|video|audio)|(?:song\s+)?lyrics)\s*$/i, "").replace(/\s+/g, " ").trim();
  }
  function identifySong(videoTitle, channel, media) {
    let cleaned = normalizeSongTitle(videoTitle), cleanArtist = (value) => value.replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim(), channelArtist = cleanArtist(channel), separator = cleaned.match(/\s+[-–—~]\s+/), left = separator ? cleaned.slice(0, separator.index) : "", right = separator ? cleaned.slice(separator.index + separator[0].length) : "";
    if (media?.artist.trim() && media.title.trim()) {
      let mediaTitle = normalizeSongTitle(media.title), artist = cleanArtist(media.artist), key = trackKey(mediaTitle);
      if (key === trackKey(cleaned) && separator) {
        if (trackKey(artist) === trackKey(right)) return { title: left, artist };
        if (trackKey(artist) === trackKey(left)) return { title: right, artist };
      } else if ([cleaned, left, right].some((value) => value && trackKey(value) === key))
        return { title: mediaTitle, artist };
    }
    return separator ? trackKey(right) === trackKey(channelArtist) ? { title: left, artist: right } : { title: right, artist: left } : { title: cleaned, artist: channelArtist };
  }

  // extension/src/media-session-bridge.ts
  function readMediaSession() {
    let result;
    function receive(event) {
      let value = event.detail;
      if (!(typeof value != "string" || value.length > 4096))
        try {
          let data2 = JSON.parse(value);
          if (typeof data2?.title != "string" || typeof data2?.artist != "string") return;
          let state = data2.state === "playing" || data2.state === "paused" ? data2.state : void 0, album = typeof data2.album == "string" ? data2.album.slice(0, 200) : void 0;
          result = { title: data2.title.slice(0, 250), artist: data2.artist.slice(0, 250), album, state };
        } catch {
        }
    }
    window.addEventListener("moodshift:media-session", receive), window.dispatchEvent(new Event("moodshift:read-media-session")), window.removeEventListener("moodshift:media-session", receive);
    let session = navigator.mediaSession, data = session?.metadata;
    return result ?? (data ? { title: data.title, artist: data.artist, album: data.album, state: session.playbackState } : void 0);
  }

  // extension/src/player-metadata.ts
  var text = (root, selector) => root.querySelector(selector)?.textContent?.trim() ?? "";
  function parsePlaybackTime(value) {
    if (/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(value))
      return value.split(":").reduce((seconds, part) => seconds * 60 + Number(part), 0);
  }
  function mediaClock(media) {
    if (!(!media || !Number.isFinite(media.duration) || media.duration <= 0))
      return { duration: media.duration, position: media.currentTime, paused: media.paused || media.ended, rate: media.playbackRate };
  }
  function musicRecording(doc) {
    function read(value) {
      if (!value || typeof value != "object") return;
      let node = value;
      if (!(Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]]).some((type) => type === "MusicRecording" || type === "https://schema.org/MusicRecording")) return;
      let artist = Array.isArray(node.byArtist) ? node.byArtist[0] : node.byArtist, name = artist && typeof artist == "object" ? artist.name : artist;
      if (typeof node.name == "string" && typeof name == "string") return { title: node.name, artist: name };
    }
    for (let script of Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).slice(0, 12)) {
      let raw = script.textContent;
      if (!(!raw || raw.length > 64e3))
        try {
          let node = JSON.parse(raw), nodes = Array.isArray(node) ? node : Array.isArray(node?.["@graph"]) ? [node, ...node["@graph"].slice(0, 24)] : [node];
          for (let candidate of nodes.slice(0, 25)) {
            let recording = read(candidate);
            if (recording) return recording;
          }
        } catch {
        }
    }
  }
  function complete(value) {
    return !!(value && trackKey(value.title) && trackKey(value.artist));
  }
  function matchingAlbum(song, metadata) {
    if (metadata?.album && trackKey(song.title) === trackKey(normalizeSongTitle(metadata.title)) && trackKey(song.artist) === trackKey(metadata.artist)) return metadata.album.trim().slice(0, 200) || void 0;
  }
  function readSongPlayback(doc, url, media, metadata) {
    let source = "browser", song, positionText = "", durationText = "", paused, trackLink;
    if (url.hostname === "open.spotify.com") {
      let nowPlaying = doc.querySelector('[data-testid="now-playing-widget"], .now-playing'), title2 = nowPlaying?.querySelector('[data-testid="context-item-link"], a[href*="/track/"]');
      song = { title: title2?.textContent?.trim() ?? "", artist: nowPlaying ? text(nowPlaying, 'a[href*="/artist/"]') || text(nowPlaying, '[data-testid="context-item-info-subtitles"]') : "" }, trackLink = title2?.getAttribute("href"), positionText = text(doc, '[data-testid="playback-position"]'), durationText = text(doc, '[data-testid="playback-duration"]');
      let control = doc.querySelector('[data-testid="control-button-playpause"]')?.getAttribute("aria-label");
      /^(?:play|pause)\b/i.test(control ?? "") && (paused = /^play\b/i.test(control)), source = "spotify";
    } else if (url.hostname === "music.youtube.com") {
      let player = doc.querySelector("ytmusic-player-bar");
      if (player) {
        song = { title: text(player, ".title"), artist: text(player, ".byline").split("\u2022")[0].trim() || text(player, ".byline a") };
        let time = text(player, ".time-info").split("/");
        positionText = time[0]?.trim(), durationText = time[1]?.trim() ?? "", paused = player.hasAttribute("playing") ? !1 : void 0;
      }
      source = "youtube-music";
    } else if (["soundcloud.com", "www.soundcloud.com"].includes(url.hostname)) {
      let link = doc.querySelector(".playbackSoundBadge__titleLink");
      song = { title: link?.textContent?.trim() ?? "", artist: text(doc, ".playbackSoundBadge__lightLink") }, trackLink = link?.getAttribute("href"), positionText = text(doc, '.playbackTimeline__timePassed [aria-hidden="true"], .playbackTimeline__timePassed'), durationText = text(doc, '.playbackTimeline__duration [aria-hidden="true"], .playbackTimeline__duration');
      let button = doc.querySelector(".playControl");
      button && (paused = !button.classList.contains("playing")), source = "soundcloud";
    }
    if (!complete(song)) {
      let recording = musicRecording(doc), meta = (name) => doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute("content") ?? "", explicitMusic = meta("og:type") === "music.song" || recording || media?.tagName === "AUDIO", tagged = explicitMusic ? { title: meta("og:title") || doc.title, artist: meta("music:artist") || meta("artist") } : void 0;
      song = (explicitMusic || source !== "browser") && complete(metadata) ? metadata : complete(recording) ? recording : complete(tagged) ? tagged : void 0, source = "browser";
    }
    let duration = parsePlaybackTime(durationText), position = parsePlaybackTime(positionText), native = mediaClock(media), playerClock = duration !== void 0 && position !== void 0 && duration > 0 && position <= duration + 1 ? { duration, position: Math.min(position, duration), paused: paused ?? metadata?.state !== "playing", rate: 1 } : void 0, clock = native && (!playerClock || Math.abs(native.duration - playerClock.duration) <= 2) ? native : playerClock;
    if (!clock && !song) return null;
    let title = normalizeSongTitle(song?.title.slice(0, 250) ?? "").slice(0, 200), artist = song?.artist.trim().slice(0, 200) ?? "", identity = trackLink?.split(/[?#]/)[0].slice(0, 250) || (title && artist ? `${trackKey(title)}:${trackKey(artist)}` : url.pathname.slice(0, 250));
    return {
      trackId: `${url.hostname}:${identity}`,
      source,
      song: { title, artist, duration: clock?.duration ?? 0, album: matchingAlbum({ title, artist }, metadata) },
      position: clock?.position ?? 0,
      paused: clock?.paused ?? !0,
      rate: clock?.rate ?? 1
    };
  }

  // extension/src/playback-speed.ts
  var PlaybackSpeedLease = class {
    set(owner, enabled, player) {
      if (!enabled)
        return this.release(owner), this.blocked === owner && (this.blocked = void 0), { state: "idle" };
      if (this.blocked === owner) return { state: "unavailable", message: "Playback speed changed in the player. Reverb remains active." };
      if (this.owned && (this.owned.owner !== owner || this.owned.player !== player) && this.release(), !player || !Number.isFinite(player.duration) || player.duration <= 0)
        return this.release(), { state: "unavailable", message: "Reverb active. Slowing is unavailable for this playback." };
      if (this.owned && Math.abs(player.playbackRate - this.owned.applied) > 1e-3)
        return this.blocked = owner, this.release(), { state: "unavailable", message: "Playback speed changed in the player. Reverb remains active." };
      if (!this.owned) {
        let original = player.playbackRate;
        if (!Number.isFinite(original) || original < 0.5 || original > 2) return { state: "unavailable", message: "Reverb active. Use a player speed between 0.5\xD7 and 2\xD7 to enable slowing." };
        this.owned = { owner, player, original, applied: original * 0.85 };
        try {
          if (player.playbackRate = this.owned.applied, Math.abs(player.playbackRate - this.owned.applied) > 1e-3) throw new Error("Player rejected rate.");
        } catch {
          return this.release(), { state: "unavailable", message: "Reverb active. The player refused speed control." };
        }
      }
      return clearTimeout(this.timer), this.timer = setTimeout(() => this.release(), 7e3), { state: "active", rate: player.playbackRate };
    }
    release(owner) {
      if (owner && this.owned?.owner !== owner) return;
      clearTimeout(this.timer);
      let owned = this.owned;
      if (this.owned = void 0, owned && Math.abs(owned.player.playbackRate - owned.applied) < 1e-3)
        try {
          owned.player.playbackRate = owned.original;
        } catch {
        }
    }
  };

  // extension/src/youtube-playback.ts
  var mediaEvents = [
    "timeupdate",
    "play",
    "pause",
    "playing",
    "seeking",
    "seeked",
    "ratechange",
    "durationchange",
    "loadedmetadata",
    "emptied",
    "ended"
  ], world = globalThis;
  if (!world.moodshiftWatchingPlayback) {
    world.moodshiftWatchingPlayback = !0;
    let reverbSpeed = new PlaybackSpeedLease();
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (location.hostname !== "www.youtube.com" || message?.type !== "REVERB_PLAYBACK" || sender.id !== chrome.runtime.id || typeof message.owner != "string" || message.owner.length > 120 || typeof message.enabled != "boolean") return;
      let player = document.querySelector("#movie_player.ad-showing") ? void 0 : document.querySelector("#movie_player video.html5-main-video") ?? void 0;
      reply(reverbSpeed.set(message.owner, message.enabled, player));
    }), document.addEventListener("yt-navigate-start", () => reverbSpeed.release()), window.addEventListener("pagehide", () => reverbSpeed.release()), chrome.runtime.onConnect.addListener(watch);
  }
  function watch(port) {
    if (port.name !== youtubePlaybackPort) return;
    let player, navigating = !1, lastReport = "", lastSample = -1 / 0;
    function report(playback) {
      let payload = JSON.stringify(playback);
      lastReport !== payload && (lastReport = payload, port.postMessage(playback));
    }
    function watchPlayback(event) {
      if (event?.type === "timeupdate" && performance.now() - lastSample < 180) return;
      lastSample = performance.now();
      let url = new URL(location.href), id = youtubeVideoId(url), youtube = url.hostname === "www.youtube.com", watch2 = youtube ? document.querySelector("ytd-watch-flexy") : null, media = youtube ? [] : Array.from(document.querySelectorAll("audio, video")), video = youtube ? document.querySelector("#movie_player video.html5-main-video") ?? void 0 : media.find((element) => !element.paused && !element.ended && Number.isFinite(element.duration)) ?? media.find((element) => Number.isFinite(element.duration) && element.duration > 0);
      if (video !== player) {
        for (let name of mediaEvents)
          player?.removeEventListener(name, watchPlayback), video?.addEventListener(name, watchPlayback);
        player = video;
      }
      if (!youtube) {
        report(readSongPlayback(document, url, player, readMediaSession()));
        return;
      }
      let title = watch2?.querySelector("ytd-watch-metadata h1")?.textContent?.trim();
      if (!id || navigating || watch2?.getAttribute("video-id") !== id || !title) {
        report(null);
        return;
      }
      let channel = watch2.querySelector("#owner ytd-channel-name a")?.textContent?.trim() ?? "", ad = !!document.querySelector("#movie_player.ad-showing"), metadata = ad ? void 0 : readMediaSession(), song = identifySong(title, channel, metadata), content = !ad && video && Number.isFinite(video.duration) && video.duration > 0 ? video : void 0;
      report({
        videoId: id,
        song: { ...song, album: matchingAlbum(song, metadata), duration: content?.duration ?? 0 },
        position: content?.currentTime ?? 0,
        paused: !content || content.paused || content.ended,
        rate: content?.playbackRate ?? 1,
        ad
      });
    }
    function navigationStart() {
      navigating = !0, report(null);
    }
    function navigationFinish() {
      navigating = !1, watchPlayback();
    }
    let interval = setInterval(watchPlayback, 350);
    document.addEventListener("yt-navigate-start", navigationStart), document.addEventListener("yt-navigate-finish", navigationFinish), port.onDisconnect.addListener(() => {
      clearInterval(interval), document.removeEventListener("yt-navigate-start", navigationStart), document.removeEventListener("yt-navigate-finish", navigationFinish);
      for (let name of mediaEvents) player?.removeEventListener(name, watchPlayback);
    }), watchPlayback();
  }
})();
