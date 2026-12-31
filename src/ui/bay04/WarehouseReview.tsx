"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Scene = { draw: (position: number) => void; dispose: () => void };
type Renderer = { createTour: (canvas: HTMLCanvasElement) => Promise<Scene> };
const rendererUrl = "/tour/warehouse.js";

export function WarehouseReview() {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const seek = useRef<HTMLInputElement>(null);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    const section = stage.current;
    const slider = seek.current;
    if (!requested || !node || !section || !slider) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const wide = matchMedia("(min-width: 820px) and (hover: hover)");
    let frame = 0, closed = false, visible = true, position = 0;
    let scene: Scene | undefined;
    let nearBudget = 0;
    const fail = () => { setFailed(true); setRequested(false); setReady(false); };
    const schedule = () => {
      if (!frame && visible && !document.hidden && scene) frame = requestAnimationFrame(draw);
    };
    function draw() {
      frame = 0;
      if (closed || !scene || !visible || document.hidden) return;
      const start = performance.now();
      try { scene.draw(position); }
      catch { fail(); return; }
      if (performance.now() - start > 33.3) nearBudget++;
      else nearBudget = Math.max(0, nearBudget - 1);
      if (nearBudget === 3) {
        node?.style.setProperty("width", "70%");
        node?.style.setProperty("height", "70%");
        node?.style.setProperty("transform", "scale(1.429)");
        node?.style.setProperty("transform-origin", "top left");
        schedule();
      }
      if (nearBudget > 8) fail();
    }
    const scroll = () => {
      if (!wide.matches || !scene) return;
      const rect = section.getBoundingClientRect();
      position = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - window.innerHeight)));
      slider.value = String(Math.round(position * 120));
      schedule();
    };
    const scrub = () => { position = Number(slider.value) / 120; schedule(); };
    const changed = () => { if (preference.matches) fail(); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); });
    observer.observe(node);
    const timeout = window.setTimeout(fail, 12_000);
    node.addEventListener("webglcontextlost", fail);
    slider.addEventListener("input", scrub);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", schedule);
    preference.addEventListener("change", changed);
    if (preference.matches || !window.WebGL2RenderingContext) queueMicrotask(fail);
    else void (import(/* webpackIgnore: true */ rendererUrl) as Promise<Renderer>).then(module => {
      if (!closed) return module.createTour(node);
    }).then(instance => {
      if (!instance) return;
      if (closed) { instance.dispose(); return; }
      scene = instance;
      window.clearTimeout(timeout);
      setReady(true);
      schedule();
    }).catch(() => { if (!closed) fail(); });
    return () => {
      closed = true;
      window.clearTimeout(timeout);
      cancelAnimationFrame(frame);
      observer.disconnect();
      node.removeEventListener("webglcontextlost", fail);
      slider.removeEventListener("input", scrub);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", schedule);
      preference.removeEventListener("change", changed);
      scene?.dispose();
    };
  }, [requested]);

  return <main className="bg-ivory">
    <header className="container-site flex flex-wrap items-center justify-between gap-3 py-4">
      <h1 className="market-heading">Original Bay 04 renderer review</h1><Link className="market-link" href="/">Back to the marketplace</Link>
    </header>
    <section ref={stage} data-track={ready ? "on" : "off"} className="bay04-tour" aria-label="Warehouse WebGL preview">
      <div className="bay04-opening">
        <picture className="bay04-poster">
          <source media="(max-aspect-ratio: 5/4)" srcSet="/bay04-v2/portrait-exterior.webp" />
          <img src="/bay04-v2/wide-exterior.webp" width={768} height={448} alt="Bay 04 loading doors" />
        </picture>
        {requested && <canvas ref={canvas} className="bay04-canvas" style={{ opacity: ready ? 1 : 0 }} aria-hidden />}
        <div className="bay04-foot"><div className="bay04-controls">
          <button type="button" className="bay04-mode" onClick={() => { setFailed(false); setReady(false); setRequested(!requested); }}>
            {requested ? ready ? "Exit WebGL" : "Cancel loading" : "Start WebGL"}
          </button>
          {requested && <label className="bay04-camera-input">Camera position <input ref={seek} type="range" min={0} max={120} defaultValue={0} disabled={!ready} /></label>}
          {failed && <p role="status">WebGL is unavailable on this device. The marketplace has a lightweight walkthrough.</p>}
        </div></div>
      </div>
    </section>
  </main>;
}
