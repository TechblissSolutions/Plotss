"use client";

import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { T } from "../content";
import { FilmFrames, frameCount, type FilmProfile } from "./film-frames";

const chapters = [
  { file: "exterior", title: "Loading bay 04", caption: "Illustrative warehouse exterior", position: 0 },
  { file: "entry", title: "At the threshold", caption: "The loading bay opens onto the warehouse", position: .44 },
  { file: "aisle", title: "Along the aisle", caption: "Warehouse aisle with storage racks", position: .88 },
];
const chapterAt = (position: number) => position < .26 ? 0 : position < .58 ? 1 : 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const wideQuery = "(min-width: 820px) and (min-height: 560px) and (hover: hover)";
type Mode = "poster" | "loading" | "film" | "failure";
type Connection = EventTarget & { saveData?: boolean };

function getConnection() {
  return (navigator as Navigator & { connection?: Connection }).connection;
}

export function HybridTour({ children, approved = false }: { children: ReactNode; approved?: boolean }) {
  const ready = useHydrated();
  const root = useRef<HTMLElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const position = useRef(0);
  const photoRequest = useRef(0);
  const seek = useRef<((next: number) => void) | null>(null);
  const [requested, setRequested] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [wide, setWide] = useState(false);
  const [profile, setProfile] = useState<FilmProfile>("portrait");
  const [mode, setMode] = useState<Mode>("poster");
  const [photo, setPhoto] = useState(0);
  const [chapter, setChapter] = useState(0);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = matchMedia(wideQuery);
    const landscape = matchMedia("(min-aspect-ratio: 5/4)");
    const connection = getConnection();
    const update = () => {
      const allowed = !motion.matches && !connection?.saveData;
      setMotionAllowed(allowed);
      setWide(desktop.matches);
      setProfile(landscape.matches ? "wide" : "portrait");
      if (!allowed) {
        setRequested(false);
        setMode("poster");
      }
    };
    const initial = requestAnimationFrame(update);
    motion.addEventListener("change", update);
    desktop.addEventListener("change", update);
    landscape.addEventListener("change", update);
    connection?.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(initial);
      motion.removeEventListener("change", update);
      desktop.removeEventListener("change", update);
      landscape.removeEventListener("change", update);
      connection?.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    const stage = root.current;
    const sticky = opening.current;
    const canvas = surface.current;
    if (!requested || !motionAllowed || !stage || !sticky || !canvas) return;
    const frames = new FilmFrames(profile, approved);
    let closed = false;
    let frame = 0;
    let last = -1;
    let waiting = -1;
    let initialized = false;
    let visible = true;
    let shownChapter = -1;
    const current = () => Math.round(position.current * (frameCount - 1));
    const schedule = () => { if (!frame && !closed && !document.hidden && visible) frame = requestAnimationFrame(render); };
    const fail = () => {
      if (closed) return;
      closed = true;
      frames.dispose();
      setRequested(false);
      setMode("failure");
    };
    const timeout = window.setTimeout(fail, 10_000);
    const geometry = () => ({
      start: window.scrollY + stage.getBoundingClientRect().top - (parseFloat(getComputedStyle(sticky).top) || 0),
      distance: Math.max(1, stage.offsetHeight - sticky.offsetHeight),
    });

    function render() {
      frame = 0;
      if (closed || !initialized || !visible || document.hidden) return;
      const index = current();
      if (index === last) return;
      frames.prepare(index, index - last);
      const drawn = frames.draw(canvas!, index);
      if (drawn === false) { fail(); return; }
      if (drawn === null) {
        if (waiting === index) return;
        waiting = index;
        void frames.wait(index).then(() => {
          if (waiting === index) waiting = -1;
          schedule();
        }).catch((error: unknown) => {
          if (waiting === index) waiting = -1;
          if (current() === index && !(error instanceof DOMException && error.name === "AbortError")) fail();
        });
        return;
      }
      const renderedPosition = index / (frameCount - 1);
      canvas!.dataset.frame = String(index);
      if (indicator.current) indicator.current.style.transform = `scaleX(${renderedPosition})`;
      const next = chapterAt(renderedPosition);
      if (next !== shownChapter) { shownChapter = next; setChapter(next); }
      if (slider.current) slider.current.value = String(index);
      last = index;
    }

    const scroll = () => {
      if (!wide || !initialized || stage.dataset.track !== "on") return;
      const { start, distance } = geometry();
      position.current = clamp((window.scrollY - start) / distance);
      schedule();
    };
    seek.current = (next) => {
      position.current = next;
      if (wide && initialized && stage.dataset.track === "on") {
        const { start, distance } = geometry();
        window.scrollTo({ top: start + distance * next, behavior: "instant" });
      }
      schedule();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible && initialized) frames.dispose();
      if (visible) schedule();
    });
    observer.observe(sticky);
    const visibility = () => {
      if (document.hidden && initialized) frames.dispose();
      else schedule();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    void frames.preload(current()).then(() => {
      if (closed) return;
      initialized = true;
      window.clearTimeout(timeout);
      setMode("film");
      schedule();
    }).catch(fail);
    return () => {
      closed = true;
      seek.current = null;
      window.clearTimeout(timeout);
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
      frames.dispose();
    };
  }, [requested, wide, profile, motionAllowed, approved]);

  function choose(index: number) {
    const next = chapters[index];
    if (mode === "film") {
      if (slider.current) slider.current.value = String(Math.round(next.position * (frameCount - 1)));
      seek.current?.(next.position);
      return;
    }
    const revision = ++photoRequest.current;
    const image = new Image();
    image.src = approved ? `/bay04-v2/${profile}-${next.file}.webp` : `/tour/${next.file}.webp`;
    void image.decode().then(() => { if (photoRequest.current === revision) setPhoto(index); }).catch(() => {});
  }

  function toggle() {
    photoRequest.current++;
    if (requested) {
      setRequested(false);
      setMode("poster");
      if (wide && opening.current && root.current && root.current.getBoundingClientRect().top < 0) {
        root.current.scrollIntoView({ block: "start", behavior: "instant" });
      }
    } else {
      position.current = chapters[photo].position;
      setMode("loading");
      setRequested(true);
    }
  }

  const visual = chapters[mode === "film" ? chapter : photo];
  return <section ref={root} className="bay04-tour bay04-hybrid" data-track={wide && mode === "film" ? "on" : "off"} data-mode={mode}
    data-chapter={visual.file} aria-label="Bay 04 warehouse walkthrough">
    <div className="bay04-opening" ref={opening}>
      <picture className="bay04-poster">
        {approved ? <source media="(max-aspect-ratio: 5/4)" srcSet={`/bay04-v2/portrait-${chapters[photo].file}.webp`} /> :
          photo === 0 && <source media="(max-width: 819px)" srcSet="/tour/exterior-mobile.webp" />}
        <img src={approved ? `/bay04-v2/wide-${chapters[photo].file}.webp` : `/tour/${chapters[photo].file}.webp`} alt={chapters[photo].caption} width={approved ? 768 : 1440} height={approved ? 448 : 850} fetchPriority="high" />
      </picture>
      {requested && <canvas ref={surface} className="bay04-film" aria-hidden="true" />}
      <div className="bay04-copy">{children}</div>
      <div className="bay04-foot">
        <span ref={indicator} className="bay04-progress" aria-hidden="true" />
        <div className="bay04-caption"><strong>{visual.title}</strong><span>{visual.caption}</span></div>
        <div className="bay04-controls">
          <div className="bay04-steps" aria-label="Walkthrough chapters">
            {chapters.map(({ title }, index) => <button type="button" key={title} disabled={!ready || mode === "loading"}
              aria-label={title} aria-pressed={(mode === "film" ? chapter : photo) === index} onClick={() => choose(index)}>{index + 1}</button>)}
          </div>
          <button type="button" className="bay04-mode" disabled={!ready || (!motionAllowed && !requested)} onClick={toggle}>
            {mode === "loading" ? <T k="bay04.cancel-film">Cancel loading</T> : mode === "film" ? <T k="bay04.exit-film">Exit walkthrough</T>
              : mode === "failure" ? <T k="bay04.retry-film">Retry walkthrough</T> : <T k="bay04.explore-film">Explore walkthrough</T>}
          </button>
          <a href="#property-search"><T k="bay04.skip-search">Skip to search</T><ArrowDown size={16} aria-hidden /></a>
        </div>
        <div className="bay04-film-controls">
          {mode === "film" ? <label className="bay04-camera-input">
            <span><T k="bay04.camera-position">Camera position</T></span>
            <input ref={slider} type="range" min={0} max={frameCount - 1} defaultValue={Math.round(chapters[photo].position * (frameCount - 1))}
              onInput={(event) => seek.current?.(Number(event.currentTarget.value) / (frameCount - 1))} />
          </label> : <p role="status" className="bay04-mode-note">
            {mode === "loading" ? <T k="bay04.film-loading">Preparing the walkthrough…</T>
              : mode === "failure" ? <T k="bay04.film-fallback">The walkthrough could not load. Photo chapters are available.</T>
              : ready && !motionAllowed ? <T k="bay04.photos-only">Photo chapters are available.</T> : null}
          </p>}
        </div>
        <noscript><a href={approved ? "/bay04-v2/wide-entry.webp" : "/tour/entry.webp"}>View the loading bay threshold</a> · <a href={approved ? "/bay04-v2/wide-aisle.webp" : "/tour/aisle.webp"}>View the warehouse aisle</a></noscript>
      </div>
    </div>
  </section>;
}
