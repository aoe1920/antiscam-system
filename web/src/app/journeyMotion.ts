const filmDuration = 12.10;
export const duration = filmDuration + .32;
const films = { wide: "/videos/intro-wide.mp4", tall: "/videos/intro-tall.mp4" };
const patience = 900;
const fps = 24;
const handsOff = 2000;
const gestureGap = 150;

export type FilmState = "waiting" | "running" | "paused";

function savesData() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  return Boolean(connection?.saveData) || /2g$/.test(connection?.effectiveType ?? "");
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function ease(start: number, end: number, time: number) {
  const t = clamp((time - start) / (end - start));
  return t * t * (3 - 2 * t);
}

const transitions = [
  [0, 0], [.33, 1.1], [1.55, 2.3], [2.73, 3.52],
  [3.86, 4.58], [6.30, 6.97], [8.55, 9.56], [10.41, 10.94],
];
const captions = [
  [-1, .55], [.88, 1.72], [2.08, 2.96], [3.27, 4.04],
  [4.56, 5.79], [9.21, 10.21], [11.23, 11.83],
];

export function bindJourney(modal: HTMLDialogElement, track: HTMLElement, complete: () => void, report: (state: FilmState) => void) {
  const layers = Array.from(modal.querySelectorAll<HTMLElement>(".journey-scene"));
  const copies = modal.querySelectorAll<HTMLElement>(".journey-copy");
  const quote = modal.querySelector<HTMLElement>(".journey-quote")!;
  const drop = modal.querySelector<HTMLElement>(".journey-drop")!;
  const hint = modal.querySelector<HTMLElement>(".journey-hint")!;
  const droplets = modal.querySelectorAll<HTMLElement>(".journey-spray i");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = matchMedia("(max-aspect-ratio: 3/4)");
  const flight = modal.querySelector<HTMLElement>(".journey-flight")!;
  const video = flight.querySelector("video")!;
  const canvas = flight.querySelector("canvas")!;
  const context = canvas.getContext("2d", { alpha: false });
  const day = bindDaylight(modal);
  let firstFrameRetry = 0;
  let attempts = 0;
  let flightReady = false;
  let swapping = false;
  let stalled = false;
  let stallTimer = 0;
  let download: AbortController | null = null;
  let localFilm = "";
  let frame = 0;
  let position = 0;
  let lastTime = 0;
  let mode: "waiting" | "hand" | "auto" = "waiting";
  let paused = false;
  let playing = false;
  let refused = false;
  let touching = false;
  let gesture = 0;
  let restTimer = 0;
  let filmTop = 0;

  function filmRuns() {
    return flightReady && !stalled && !reduced.matches;
  }

  function scrollRange() {
    return Math.max(1, track.scrollHeight - track.clientHeight);
  }

  function placeOf(seconds: number) {
    const last = Math.max(1, Math.round(video.duration * fps) - 1);
    return clamp((seconds * fps - .5) / last) * filmDuration;
  }

  function playFilm() {
    if (playing || swapping || video.seeking || document.hidden || !Number.isFinite(video.duration)) return;
    if (Math.abs(placeOf(video.currentTime) - position) > .02) {
      seekFlight();
      return;
    }
    playing = true;
    clearTimeout(stallTimer);
    video.play()?.catch((reason: unknown) => {
      playing = false;
      if ((reason as DOMException)?.name === "NotAllowedError") refused = true;
    });
  }

  function haltFilm() {
    if (!playing) return;
    playing = false;
    video.pause();
    openLocalFilm();
  }

  function openLocalFilm() {
    if (localFilm && video.getAttribute("src") !== localFilm) openFilm(localFilm);
  }

  function startAuto() {
    clearTimeout(restTimer);
    mode = "auto";
    paused = false;
    report("running");
    schedule();
  }

  function takeOver() {
    clearTimeout(gesture);
    gesture = 0;
    if (mode === "auto") haltFilm();
    mode = "hand";
  }

  function awaitRest(delay = handsOff) {
    clearTimeout(restTimer);
    if (paused || reduced.matches || video.error || !video.hasAttribute("src")) return;
    restTimer = window.setTimeout(() => {
      if (mode !== "hand" || touching) return;
      if (frame || !filmRuns()) awaitRest(gestureGap);
      else startAuto();
    }, delay);
  }

  function holdGesture() {
    clearTimeout(gesture);
    gesture = window.setTimeout(() => {
      gesture = 0;
      if (touching) holdGesture();
    }, gestureGap);
  }

  function toggle() {
    if (mode === "waiting" || paused) {
      startAuto();
      return;
    }
    takeOver();
    clearTimeout(restTimer);
    paused = true;
    report("paused");
  }

  function seekFlight() {
    if (!flightReady || playing || video.seeking || !Number.isFinite(video.duration)) return;
    const last = Math.max(0, Math.round(video.duration * fps) - 1);
    const target = Math.round(clamp(position / filmDuration) * last);
    if (Math.floor(video.currentTime * fps) !== target) {
      video.currentTime = (target + .5) / fps;
      clearTimeout(stallTimer);
      stallTimer = window.setTimeout(waitOnPhotos, patience);
    }
  }

  function waitOnPhotos() {
    if (!download) return;
    stalled = true;
    paint(position);
    schedule();
  }

  function showFlight() {
    if (video.seeking || video.readyState < 2 || !video.videoWidth || reduced.matches) return;
    if (stalled && download) return;
    if (swapping) {
      swapping = false;
      const before = video.currentTime;
      seekFlight();
      if (video.currentTime !== before) return;
    }
    clearTimeout(stallTimer);
    if (context) {
      if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
      if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0);
      if (!flightReady) {
        const pixel = context.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data;
        if (pixel[0] + pixel[1] + pixel[2] < 12 && attempts++ < 8) {
          if (attempts === 1) video.currentTime = 1 / 48;
          else firstFrameRetry = requestAnimationFrame(showFlight);
          return;
        }
      }
      canvas.hidden = false;
    }
    if (flightReady && !stalled) {
      seekFlight();
      return;
    }
    stalled = false;
    flightReady = true;
    paint(position);
  }

  function openFilm(source: string) {
    cancelAnimationFrame(firstFrameRetry);
    clearTimeout(stallTimer);
    attempts = 0;
    swapping = flightReady;
    playing = false;
    video.src = source;
    video.load();
    if (swapping) stallTimer = window.setTimeout(waitOnPhotos, patience);
  }

  function dropDownload() {
    download?.abort();
    download = null;
    if (localFilm) URL.revokeObjectURL(localFilm);
    localFilm = "";
  }

  async function keepWholeFilm(source: string) {
    const request = new AbortController();
    download = request;
    try {
      const response = await fetch(source, { signal: request.signal });
      if (!response.ok) throw new Error(String(response.status));
      const film = await response.blob();
      if (download !== request) return;
      download = null;
      localFilm = URL.createObjectURL(film);
      if (!playing || video.readyState < 3) openFilm(localFilm);
    } catch {
      if (download !== request) return;
      download = null;
      if (stalled) showFlight();
    }
  }

  function configureFlight() {
    dropDownload();
    if (reduced.matches || savesData()) {
      video.removeAttribute("src");
      video.load();
      fallback();
      return;
    }
    const source = portrait.matches ? films.tall : films.wide;
    openFilm(source + "?stream");
    void keepWholeFilm(source);
    paint(position);
  }

  function fallback() {
    cancelAnimationFrame(firstFrameRetry);
    clearTimeout(stallTimer);
    attempts = 0;
    flightReady = false;
    swapping = false;
    stalled = false;
    canvas.hidden = true;
    playing = false;
    clearTimeout(restTimer);
    if (mode === "auto") takeOver();
    if (mode !== "waiting") report("waiting");
    paused = false;
    paint(position);
  }

  function paint(time: number) {
    const calm = reduced.matches;
    const imageHeight = Math.max(track.clientWidth / 1.78, track.clientHeight);
    const useVideo = filmRuns();
    if (useVideo) {
      flight.hidden = false;
      flight.style.opacity = "1";
      if (playing) context?.drawImage(video, 0, 0);
      else if (mode !== "auto" || refused) seekFlight();
      day.paint(time);
      return;
    }
    day.reset();
    flight.hidden = true;
    hint.style.opacity = String(1 - ease(.02, .32, time));
    hint.hidden = time > .32;
    layers.forEach((layer, index) => {
      const [start, end] = transitions[index];
      const next = transitions[index + 1];
      const entry = !index ? 1 : ease(start, end, time);
      const exit = next ? ease(next[0], next[1], time) : 0;
      layer.style.visibility = entry === 0 || exit === 1 ? "hidden" : "visible";
      if (!entry || exit === 1) return;

      const phase = clamp((time - start) / ((next?.[1] ?? duration) - start));
      layer.style.setProperty("--travel", String(calm ? 0 : phase * 2 - 1));
      layer.style.setProperty("--edge", (entry * 200 - 50) + "%");
      layer.style.opacity = String(calm ? entry : ease(0, .54, entry));
      const pan = index === 3 || index === 4 ? 1 - entry : 0;
      layer.style.transform = calm ? "none" : "translateY(" + pan * 38 + "%)";
    });

    copies.forEach((copy, index) => {
      const [start, end] = captions[index];
      const alpha = ease(start, start + .18, time) * (1 - ease(end - .18, end, time));
      copy.style.opacity = String(alpha);
      copy.setAttribute("aria-hidden", String(alpha < .15));
      const center = index ? (start + end) / 2 : 0;
      const drift = index === 1 || index === 3 ? 104 : 31;
      copy.style.setProperty("--shift", (calm ? 0 : (center - time) * drift) + "vh");
      copy.style.setProperty("--line", String(ease(start + .09, start + .28, time)));
    });

    const words = ease(10.21, 10.37, time) * (1 - ease(10.64, 10.79, time));
    quote.style.opacity = String(words);
    quote.setAttribute("aria-hidden", String(words < .15));
    modal.style.setProperty("--header", String(1 - ease(11.51, 11.74, time)));
    const spray = ease(6.41, 6.91, time) * (1 - ease(6.91, 7.44, time));
    modal.style.setProperty("--spray", String(calm ? 0 : spray));
    if (spray && !calm) {
      droplets.forEach((particle, i) => {
        const age = clamp((time - 6.41 - (i % 7) * .045) / .8);
        const side = Math.sin(i * 12.7);
        const velocity = 60 + 42 * Math.cos(i * 3.7);
        particle.style.left = 44 + side * 44 * age + "%";
        particle.style.top = 72 - velocity * age + 78 * age * age + "%";
        particle.style.opacity = String(Math.sin(age * Math.PI));
        particle.style.transform = "scale(" + (.42 + (i % 5) * .25) + ")";
      });
    }
    const slide = ease(9.50, 10.13, time);
    const fall = clamp((time - 10.46) / .57);
    const offset = (1 - slide) * imageHeight;
    const x = 47.5 + 2.5 * fall;
    const y = 46 + 20 * fall * fall;
    drop.style.left = 'calc(' + x + '% + ' + offset * .092 + 'px)';
    drop.style.top = 'calc(' + y + '% - ' + offset * .143 + 'px)';
    drop.style.opacity = String(calm ? 0 : ease(9.26, 9.56, time) * (1 - ease(11.00, 11.05, time)));
    drop.style.setProperty("--size", "1");
    const impact = ease(11.02, 11.71, time);
    modal.style.setProperty("--impact", String(calm ? 0 : impact));
    const reveal = ease(11.86, duration, time);
    const softFocus = calm ? 0 : 3 * (1 - ease(11.86, 12.31, time));
    modal.style.setProperty("--lake-blur", (reveal > 0 ? softFocus : 0) + "px");
    modal.style.opacity = String(1 - reveal);
  }

  function syncScroll() {
    if (gesture) return;
    track.scrollTop = position / duration * scrollRange();
    filmTop = track.scrollTop;
  }

  function drawAuto(elapsed: number) {
    if (filmRuns()) {
      if (position >= filmDuration) position = Math.min(duration, position + elapsed * .32 / 1350);
      else if (refused) position = Math.min(filmDuration, position + placeOf((elapsed / 1000 * fps + .5) / fps));
      else if (playing && !(video.paused && !video.ended)) position = Math.max(position, placeOf(video.currentTime));
      else {
        playing = false;
        playFilm();
      }
    }
    syncScroll();
    paint(position);
    if (position >= duration - .001) complete();
    else frame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    frame = 0;
    if (mode === "auto") {
      const elapsed = Math.max(0, Math.min(48, now - lastTime));
      lastTime = now;
      drawAuto(elapsed);
      return;
    }
    const scroll = duration * clamp(track.scrollTop / scrollRange());
    const dayActive = filmRuns();
    const target = dayActive && scroll >= filmDuration ? duration : scroll;
    const elapsed = Math.min(48, now - lastTime);
    lastTime = now;
    const distance = target - position;
    if (dayActive && position >= filmDuration && target === duration) {
      position = Math.min(duration, position + elapsed * .32 / 1350);
    } else if (reduced.matches || Math.abs(distance) < .001) {
      position = target;
    } else {
      const limit = .38 + 2.1 * ease(.16, 1.4, Math.abs(distance));
      const step = Math.min(elapsed * limit / 1000, Math.abs(distance) * (1 - Math.exp(-elapsed / 98)));
      const next = position + Math.sign(distance) * step;
      position = dayActive && next > 11.17 && distance > 0
        ? Math.min(next, position + elapsed * .00039) : next;
    }
    paint(position);
    if (position >= duration - .001 && target >= duration - .001) complete();
    else if (position !== target) frame = requestAnimationFrame(draw);
  }

  function schedule() {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function follow() {
    const top = track.scrollTop;
    const small = top < track.clientHeight * 1.5;
    if (mode === "waiting" && filmRuns() && top > 0 && small) {
      holdGesture();
      startAuto();
      return;
    }
    if (mode === "auto") {
      if (gesture && small) {
        holdGesture();
        return;
      }
      if (!gesture && Math.abs(top - filmTop) < 1.5) return;
    }
    takeOver();
    awaitRest();
    schedule();
  }

  function grab() {
    if (mode !== "auto" || gesture) return;
    takeOver();
    awaitRest();
  }

  function wheel(event: WheelEvent) {
    if (Math.abs(event.deltaY) >= 1) grab();
  }

  function touch(event: TouchEvent) {
    touching = event.touches.length > 0;
    if (mode === "waiting") return;
    if (touching) takeOver();
    if (touching) clearTimeout(restTimer);
    else if (mode === "hand") awaitRest();
  }

  function resize() {
    if (mode === "auto") syncScroll();
    schedule();
  }

  function visibility() {
    if (!document.hidden || !playing) return;
    playing = false;
    video.pause();
  }

  track.addEventListener("wheel", wheel, { passive: true });
  video.addEventListener("waiting", openLocalFilm);
  document.addEventListener("visibilitychange", visibility);
  for (const kind of ["touchstart", "touchend", "touchcancel"] as const) {
    track.addEventListener(kind, touch, { passive: true });
  }
  video.addEventListener("loadeddata", showFlight);
  video.addEventListener("seeked", showFlight);
  video.addEventListener("error", fallback);
  reduced.addEventListener("change", configureFlight);
  portrait.addEventListener("change", configureFlight);
  configureFlight();
  track.addEventListener("scroll", follow);
  window.addEventListener("resize", resize);
  function unbind() {
    clearTimeout(gesture);
    clearTimeout(restTimer);
    track.removeEventListener("wheel", wheel);
    video.removeEventListener("waiting", openLocalFilm);
    document.removeEventListener("visibilitychange", visibility);
    for (const kind of ["touchstart", "touchend", "touchcancel"] as const) {
      track.removeEventListener(kind, touch);
    }
    day.reset();
    cancelAnimationFrame(firstFrameRetry);
    cancelAnimationFrame(frame);
    video.removeEventListener("loadeddata", showFlight);
    video.removeEventListener("seeked", showFlight);
    video.removeEventListener("error", fallback);
    reduced.removeEventListener("change", configureFlight);
    portrait.removeEventListener("change", configureFlight);
    clearTimeout(stallTimer);
    dropDownload();
    video.removeAttribute("src");
    video.load();
    track.removeEventListener("scroll", follow);
    window.removeEventListener("resize", resize);
  }
  return { unbind, toggle, grab };
}

const dayCues = [
  [-1, 5.38, 1.18], [7.63, 10.43], [10.55, 15.14, 11.16],
  [15.52, 19.7], [19.95, 23.18], [24.03, 29.84, 24.94], [31.26, 36.22],
];

function bindDaylight(modal: HTMLDialogElement) {
  const titles = modal.querySelectorAll<HTMLElement>(".day-title");
  const brand = modal.querySelector<HTMLElement>(".day-brand")!;
  const tagline = modal.querySelector<HTMLElement>(".day-tagline")!;
  const logo = document.querySelector<HTMLElement>(".tbar .logo-name");
  const controls = new Map<HTMLElement, number>();
  let active = false;

  function reset() {
    if (!active) return;
    active = false;
    modal.classList.remove("is-day-film");
    logo?.style.removeProperty("visibility");
    controls.forEach((_, item) => item.style.removeProperty("--arrival"));
    controls.clear();
  }

  function paint(time: number) {
    if (!active) {
      active = true;
      modal.classList.add("is-day-film");
      modal.style.opacity = "1";
      modal.style.setProperty("--lake-blur", "0px");
      modal.querySelector<HTMLElement>(".journey-hint")!.hidden = false;
    }
    const seconds = time / filmDuration * (1023 / 24);
    const set = (key: string, value: number) => modal.style.setProperty(key, String(value));
    set("--header", 1 - ease(38.7, 39.6, seconds));
    modal.querySelector<HTMLElement>(".journey-hint")!.style.opacity = String(1 - ease(0, .85, seconds));
    titles.forEach((title, i) => {
      const [start, end, line] = dayCues[i];
      const enter = ease(start, start + .65, seconds);
      title.style.opacity = String(enter * (1 - ease(end - .61, end, seconds)));
      title.style.translate = "0 " + (1 - enter) * 10 + "px";
      if (title.matches(".day-cloud, .day-river")) {
        title.style.setProperty("--second-line", String(ease(start + .3, start + .95, seconds)));
      }
      if (line) title.style.setProperty("--subtitle", String(ease(line, line + .68, seconds)));
    });
    const progress = clamp((time - filmDuration) / (duration - filmDuration));
    const travel = ease(0, .77, progress);
    set("--film-out", ease(.01, .57, progress));
    set("--glint", ease(41.97, 42.78, seconds) * (1 - ease(.11, .81, progress)));
    tagline.style.opacity = String(ease(40.11, 40.78, seconds) * (1 - ease(41.93, 42.6, seconds)));
    brand.style.opacity = String(ease(39.5, 40.17, seconds));
    if (seconds < 39 && controls.size === 0) return;

    const rect = logo?.getBoundingClientRect();
    const compact = !rect?.width;
    const target = compact ? document.querySelector(".logo-orb")?.getBoundingClientRect() : rect;
    if (target) {
      const mix = (a: number, b: number) => a + (b - a) * travel;
      const x = mix(modal.clientWidth / 2, target.left + target.width / 2);
      const y = mix(modal.clientHeight * .192, target.top + target.height / 2);
      const size = mix(Math.min(modal.clientWidth * .13, modal.clientHeight * .096, 90),
        compact ? 8 : parseFloat(getComputedStyle(logo!).fontSize));
      brand.style.fontSize = size + "px";
      brand.style.transform = "translate3d(" + x + "px," + y + "px,0) translate(-50%,-50%)";
      brand.style.color = "color-mix(in srgb, #172c36, white " + ease(.48, .76, progress) * 100 + "%)";
      if (compact) brand.style.opacity = String(ease(39.5, 40.17, seconds) * (1 - ease(.49,.74,progress)));
    }
    if (progress > 0 && !controls.size) {
      const groups: [string, number, number][] = [
        [".ov-capsule", .10, 0], [".ov-circle", .19, .045], [".area", .24, 0],
        [".tbar > nav", .29, 0], [".ov-dock > *", .32, .035],
        [".tbar-end > *", .38, .035], [".tbar .logo", .51, 0],
        [".ov-mapbtn, .ov-note, .site-foot", .49, 0],
      ];
      for (const [selector, start, gap] of groups) {
        document.querySelectorAll<HTMLElement>(selector).forEach((el, i) => controls.set(el, start + gap * i));
      }
    }
    if (logo) logo.style.visibility = progress > 0 && progress < .77 ? "hidden" : "";
    if (progress >= .77 && logo) brand.style.opacity = "0";
    controls.forEach((start, el) => {
      if (progress === 0) el.style.removeProperty("--arrival");
      else el.style.setProperty("--arrival", String(ease(start, start + (el.matches(".logo") ? .25 : .45), progress)));
    });
    if (!progress) controls.clear();
  }
  return { paint, reset };
}
