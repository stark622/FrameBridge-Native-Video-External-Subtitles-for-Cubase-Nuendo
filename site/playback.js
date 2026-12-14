export function monitorPlayback(emit) {
  const active = new Map();
  let youtubeApi;

  function title(node) {
    if (node.dataset.watchName) return node.dataset.watchName.slice(0, 90);
    const src = node.currentSrc || node.getAttribute("src") || "";
    try { return decodeURIComponent(new URL(src, location.href).pathname.split("/").pop()).slice(0, 90); }
    catch { return ""; }
  }

  function register(node, read, label) {
    if (active.has(node)) return;
    active.set(node, { read, label, name: "", pos: null, clock: 0, seconds: 0, started: false, native: node instanceof HTMLMediaElement });
  }

  function flush(state, final = false) {
    const seconds = Math.floor(state.seconds);
    if (seconds > 0 && state.name) {
      emit("watch_time", seconds + "|" + state.name, final);
      state.seconds -= seconds;
    }
  }

  function update(state, final = false) {
    const sample = state.read();
    const name = state.label().slice(0, 90);
    if (state.name !== name) {
      flush(state, final);
      state.name = name;
      state.pos = null;
      state.seconds = 0;
      state.started = false;
    }
    const now = performance.now() / 1000;
    if (sample && name) {
      if (!state.started) {
        state.started = true;
        emit("watch_start", name, final);
      }
      if (state.pos !== null) {
        const progress = (sample.pos - state.pos) / sample.rate;
        const elapsed = now - state.clock;
        if (progress > 0 && progress <= elapsed + 0.5 && (state.native || elapsed <= 5)) {
          state.seconds += Math.min(progress, elapsed);
        }
      }
      state.pos = sample.pos;
      state.clock = now;
    } else {
      state.pos = null;
    }
    if (final || state.seconds >= 15 || !sample) flush(state, final);
  }

  function native(node) {
    if (node.matches(".demo video") && !node.dataset.watchName && !node.getAttribute("src")) return;
    register(node, () => node.paused || node.ended || node.seeking || node.readyState < 2
      ? null : { pos: node.currentTime, rate: node.playbackRate || 1 }, () => title(node));
    const state = active.get(node);
    if (state) update(state);
  }

  function youtubeLibrary() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youtubeApi) {
      youtubeApi = new Promise((resolve, reject) => {
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (typeof previous === "function") previous();
          resolve(window.YT);
        };
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.onerror = reject;
        document.head.append(script);
      });
    }
    return youtubeApi;
  }

  const attached = new WeakSet();
  function youtube(node) {
    if (attached.has(node)) return;
    attached.add(node);
    youtubeLibrary().then((YT) => {
      if (!node.isConnected || !YT?.Player) return;
      new YT.Player(node, {
        events: {
          onReady(event) {
            const player = event.target;
            register(node, () => player.getPlayerState() === YT.PlayerState.PLAYING
              ? { pos: player.getCurrentTime(), rate: player.getPlaybackRate() || 1 } : null, () => {
                const name = node.dataset.watchName;
                const video = /[?&]v=([\w-]+)/.exec(player.getVideoUrl() || "")?.[1];
                return video ? name.slice(0, 75) + " [" + video + "]" : name;
              });
            update(active.get(node));
          },
          onStateChange(event) {
            const state = active.get(node);
            if (!state) return;
            update(state);
            if (event.data === YT.PlayerState.ENDED) state.started = false;
          }
        }
      });
    }).catch(() => {});
  }

  document.addEventListener("playing", (e) => {
    if (e.target instanceof HTMLMediaElement) native(e.target);
  }, true);
  document.addEventListener("timeupdate", (e) => {
    const state = active.get(e.target);
    if (state?.native) update(state);
  }, true);
  for (const type of ["pause", "seeking", "waiting", "ended", "emptied"]) {
    document.addEventListener(type, (e) => {
      const state = active.get(e.target);
      if (state) {
        state.pos = null;
        flush(state);
        if (type === "ended" || type === "emptied") state.started = false;
      }
    }, true);
  }

  const frames = "iframe[data-watch-name][src*='enablejsapi=1']";
  const scan = () => document.querySelectorAll(frames).forEach(youtube);
  scan();
  if (document.body) new MutationObserver((records) => {
    if (records.some((record) => [...record.addedNodes].some((node) =>
      node.nodeType === 1 && (node.matches(frames) || node.querySelector(frames))))) scan();
  }).observe(document.body, { childList: true, subtree: true });

  for (const node of document.querySelectorAll("audio, video")) if (!node.paused) native(node);
  function tick(final) {
    for (const [node, state] of active) {
      if (!node.isConnected) {
        flush(state, final);
        active.delete(node);
      } else update(state, final);
    }
  }
  setInterval(() => tick(false), 1000);
  window.addEventListener("pagehide", () => tick(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) tick(true); });
}
