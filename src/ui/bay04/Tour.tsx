"use client";

import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { T } from "../content";

const chapters = [
  { file: "exterior", title: "Loading bay 04", caption: "Illustrative warehouse exterior" },
  { file: "entry", title: "At the threshold", caption: "The loading bay opens onto the warehouse" },
  { file: "aisle", title: "Along the aisle", caption: "Warehouse aisle with storage racks" },
];
const rendererPath = "/tour/tour-BI5FjodD.js";
const sceneAt = (value: number) => value < .26 ? 0 : value < .58 ? 1 : 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
type Renderer = { draw(progress: number): void; dispose(): void };

export function BayTour({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const progressBar = useRef<HTMLSpanElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [chapter, setChapter] = useState(0);
  const ready = useHydrated();
  const [track, setTrack] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [requested, setRequested] = useState(false);
  const [mode, setMode] = useState<"poster" | "loading" | "webgl" | "fallback">("poster");
  const [shown, setShown] = useState(0);
  const target = useRef(0);
  const progress = useRef(0);
  const draw = useRef<((value: number) => void) | null>(null);
  const schedule = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = root.current!;
    const sticky = opening.current!;
    const overlay = copy.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia("(min-width: 820px) and (min-height: 560px)");
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    let enabled = false;
    let frame = 0;
    let visible = true;
    let currentChapter = -1;
    let introHidden = false;
    const update = () => {
      frame = 0;
      if (!visible || document.hidden) return;
      if (enabled) {
        const length = element.offsetHeight - sticky.offsetHeight;
        target.current = length > 0 ? clamp(-element.getBoundingClientRect().top / length) : 0;
      }
      const p = progress.current = target.current;
      if (progressBar.current) progressBar.current.style.transform = `scaleX(${p})`;
      if (cameraInput.current) cameraInput.current.value = String(Math.round(100 * p));
      const canHide = enabled && p > .26 && !overlay.contains(document.activeElement);
      if (canHide !== introHidden) {
        introHidden = canHide;
        overlay.inert = canHide;
        if (canHide) overlay.setAttribute("aria-hidden", "true");
        else overlay.removeAttribute("aria-hidden");
        element.dataset.intro = canHide ? "out" : "in";
      }
      const next = sceneAt(p);
      if (next !== currentChapter) {
        currentChapter = next;
        setChapter(next);
      }
      draw.current?.(p);
    };
    const queue = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(update); };
    const settings = () => {
      const permitted = !motion.matches && !connection?.saveData;
      enabled = permitted && wide.matches;
      if (!permitted) target.current = 0;
      setMotionAllowed(permitted);
      setTrack(enabled);
      if (!permitted) {
        setRequested(false);
        setMode("poster");
      }
      queue();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        setRequested(false);
        setMode("poster");
      }
      queue();
    });
    observer.observe(sticky);
    schedule.current = queue;
    const first = requestAnimationFrame(settings);
    motion.addEventListener("change", settings);
    wide.addEventListener("change", settings);
    connection?.addEventListener("change", settings);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    overlay.addEventListener("focusin", queue);
    overlay.addEventListener("focusout", queue);
    document.addEventListener("visibilitychange", queue);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(first);
      observer.disconnect();
      schedule.current = null;
      motion.removeEventListener("change", settings);
      wide.removeEventListener("change", settings);
      connection?.removeEventListener("change", settings);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      overlay.removeEventListener("focusin", queue);
      overlay.removeEventListener("focusout", queue);
      document.removeEventListener("visibilitychange", queue);
    };
  }, []);

  useEffect(() => {
    if (!requested || !motionAllowed || !canvas.current) return;
    const surface = canvas.current;
    let renderer: Renderer | undefined;
    let stopped = false;
    let creating = false;
    let last = -1;
    let size = "";
    const slow: number[] = [];
    let expensive = 0;
    let renderedAt = 0;
    const release = () => {
      const active = renderer;
      renderer = undefined;
      draw.current = null;
      active?.dispose();
      if (active || creating) surface.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
    const fallback = () => {
      if (stopped) return;
      stopped = true;
      release();
      setMode("fallback");
      setRequested(false);
    };
    const timeout = window.setTimeout(fallback, 10_000);
    const lost = (event: Event) => { event.preventDefault(); fallback(); };
    surface.addEventListener("webglcontextlost", lost);

    async function start() {
      try {
        if (!window.WebGL2RenderingContext) {
          fallback();
          return;
        }
        const { createTour } = await import(/* webpackIgnore: true, turbopackIgnore: true */ rendererPath) as {
          createTour(target: HTMLCanvasElement): Promise<Renderer>;
        };
        if (stopped) return;
        creating = true;
        const stage = await createTour(surface);
        creating = false;
        if (stopped) {
          stage.dispose();
          surface.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
          return;
        }
        renderer = stage;
        window.clearTimeout(timeout);
        draw.current = (p) => {
          const nextSize = `${surface.clientWidth}x${surface.clientHeight}`;
          if (p === last && nextSize === size) return;
          const start = performance.now();
          try {
            stage.draw(p);
            last = p;
            size = nextSize;
            const elapsed = performance.now() - start;
            if (elapsed > 33.3) expensive++;
            else expensive = 0;
            if (renderedAt && start - renderedAt < 350) slow.push(start - renderedAt);
            else slow.length = 0;
            renderedAt = start;
            if (slow.length > 8) slow.shift();
            if (expensive >= 3 || slow.filter(value => value > 33.3).length >= 3) fallback();
          } catch { fallback(); }
        };
        draw.current(progress.current);
        if (!stopped) setMode("webgl");
      } catch { fallback(); }
    }
    void start();
    return () => {
      stopped = true;
      window.clearTimeout(timeout);
      surface.removeEventListener("webglcontextlost", lost);
      release();
    };
  }, [motionAllowed, requested]);

  useEffect(() => {
    if (mode === "webgl") schedule.current?.();
  }, [mode]);

  useEffect(() => {
    if (chapter === shown) return;
    let active = true;
    const image = new Image();
    image.src = `/tour/${chapters[chapter].file}.webp`;
    void image.decode().then(() => { if (active) setShown(chapter); }).catch(() => {});
    return () => { active = false; };
  }, [chapter, shown]);

  function step(index: number) {
    target.current = [0, .44, .88][index];
    schedule.current?.();
  }

  const visual = chapters[motionAllowed && mode === "webgl" ? chapter : shown];
  return <section ref={root} className="bay04-tour" data-track={track ? "on" : "off"}
    data-mode={motionAllowed ? mode : "poster"} data-chapter={visual.file} aria-label="Bay 04 warehouse walkthrough">
    <div className="bay04-opening" ref={opening}>
      <picture className="bay04-poster">
        {shown === 0 && <source media="(max-width: 819px)" srcSet="/tour/exterior-mobile.webp" />}
        <img src={`/tour/${chapters[shown].file}.webp`} alt="" width={1440} height={850} fetchPriority="high" />
      </picture>
      {requested && motionAllowed && <canvas ref={canvas} aria-hidden="true" className="bay04-canvas" />}
      <div className="bay04-copy" ref={copy}>{children}</div>
      <div className="bay04-foot">
        <span ref={progressBar} className="bay04-progress" aria-hidden="true" />
        <div className="bay04-caption">
          <strong>{visual.title}</strong>
          <span>{visual.caption}</span>
        </div>
        <div className="bay04-controls">
          {ready && motionAllowed && !track && <div className="bay04-steps" aria-label="Walkthrough views">
            {chapters.map(({ title }, index) => <button type="button" key={title}
              aria-label={title} aria-pressed={chapter === index} onClick={() => step(index)}>{index + 1}</button>)}
          </div>}
          {ready && motionAllowed && <button type="button" className="bay04-mode" disabled={mode === "loading"} onClick={() => {
            if (requested) {
              setRequested(false);
              setMode("poster");
            } else {
              setMode("loading");
              setRequested(true);
            }
          }}>{mode === "webgl" ? "Use photos" : mode === "loading" ? "Loading 3D" : mode === "fallback" ? "Retry 3D" : "View in 3D"}</button>}
          <a href="#property-search"><T k="bay04.skip-search">Skip to search</T><ArrowDown size={16} aria-hidden /></a>
        </div>
        {motionAllowed && mode === "webgl" && !track && <label className="bay04-camera-input">
          <span><T k="bay04.camera-position">Camera position</T></span>
          <input ref={cameraInput} type="range" min={0} max={100} defaultValue={0} onInput={event => {
            target.current = Number(event.currentTarget.value) / 100;
            schedule.current?.();
          }} />
        </label>}
        {motionAllowed && mode === "fallback" && <p role="status" className="bay04-mode-note"><T k="bay04.photo-fallback">Photo walkthrough active. 3D is unavailable right now.</T></p>}
      </div>
    </div>
  </section>;
}
