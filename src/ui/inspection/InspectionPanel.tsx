'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { Maximize, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { QuestionId } from '@/lib/enquiry-questions';
import { neutralCamera, type CameraOffsets, type CameraPreset, type ElementId, type InspectionView, type Model, type ModelState } from './model-types';

const parts: Record<ElementId, [string, string, QuestionId]> = {
  approach: ['Approach road', 'Confirm the narrowest usable width and any route restrictions before planning a visit.', 'approach'],
  gate: ['Entrance gate', 'Ask for clear gate width and height separately from the width of the road.', 'gate'],
  dock: ['Loading dock', 'Confirm which bays are available and the loading method.', 'docks'],
  floor: ['Warehouse floor', 'Check how the lister measures usable area and what the floor can carry.', 'flooring'],
  height: ['Clear height', 'Measure under the lowest fixed structure or obstruction.', 'height'],
  power: ['Electricity area', 'Check the reported capacity and connection status. kW and kVA describe different measures.', 'power'],
  parking: ['Parking and staging', 'Confirm where vehicles can park and whether limits or charges apply.', 'parking'],
  parcelWest: ['Parcel A', 'This separate sample parcel has its own boundary. Ask for the largest connected area and a current site plan.', 'contiguous'],
  parcelEast: ['Parcel B', 'This separate sample parcel has its own boundary. Ask for the largest connected area and a current site plan.', 'contiguous'],
  water: ['Water and drainage', 'Ask which services already operate and which are planned.', 'water'],
};
const warehouseParts: ElementId[] = ['approach', 'gate', 'dock', 'floor', 'height', 'power', 'parking'];
const landParts: ElementId[] = ['parcelWest', 'parcelEast', 'approach', 'power', 'water'];
const cameraOptions: { value: CameraPreset; label: string }[] = [
  { value: 'aerial', label: 'Aerial' }, { value: 'ground', label: 'Ground level' },
  { value: 'interior', label: 'Interior' }, { value: 'dock', label: 'Loading dock' },
  { value: 'truck', label: 'Truck access' }, { value: 'plan', label: 'Plan view' },
];
const chapters = [['access', 'Access'], ['space', 'Space'], ['cost', 'Cost']] as const;
type Mode = 'illustrative' | 'realistic';
const realisticEnabled = process.env.NEXT_PUBLIC_PLOTSS_REALISTIC_INSPECTION === 'enabled';

const startingView = (kind: ModelState['kind']): ModelState => ({ kind, chapter: 'access', overlay: true, measurements: true,
  roofOpen: false, preset: 'aerial', light: 'daylight', interior: false, exterior: false, shadows: 'standard' });
const diagram = (state: ModelState) => state.kind === 'plot' ? 'land' : state.chapter === 'access' ? 'access' : 'space';

function Measurements({ state }: { state: ModelState }) {
  if (state.kind === 'plot') return <div>
    <h3 className="font-bold">{state.overlay ? '1,200 m² largest contiguous parcel' : '2,400 m² total offered'}</h3>
    <p className="text-sm text-stone">Two separate 1,200 m² parcels fall 800 m² short of a 2,000 m² contiguous requirement.</p>
  </div>;
  if (state.chapter === 'access') return <div>
    <h3 className="font-bold">7.5 m at the narrowest point</h3>
    <p className="text-sm text-stone">The 12 m road in front narrows to 7.5 m. That is 1.5 m below a 9 m requirement. Turning clearance needs a separate site check.</p>
  </div>;
  if (state.chapter === 'space') return <div>
    <h3 className="font-bold">18,000 usable out of 20,000 billed sq ft</h3>
    <p className="text-sm text-stone">The 200 × 100 ft billed floor includes a 180 × 100 ft usable portion. The difference is 2,000 sq ft.</p>
  </div>;
  return <div>
    <h3 className="font-bold">₹5,40,000 known monthly cost</h3>
    <table aria-label="Illustrative monthly cost" className="my-2 w-full text-left text-sm"><tbody className="divide-y divide-line">
      <tr><th scope="row" className="py-2 font-medium">20,000 sq ft × ₹25 rent</th><td className="text-right font-tabular">₹5,00,000</td></tr>
      <tr><th scope="row" className="py-2 font-medium">20,000 sq ft × ₹2 maintenance</th><td className="text-right font-tabular">₹40,000</td></tr>
    </tbody></table>
    <p className="text-sm text-stone">This leaves ₹10,000 under ₹5,50,000 per month. Deposits and other upfront charges are separate.</p>
  </div>;
}

export function InspectionPanel({ initialKind, listingKind, restored, viewRef, onRestore, onClose, onAsk }: {
  initialKind: ModelState['kind']; listingKind?: ModelState['kind']; restored?: InspectionView; viewRef: RefObject<InspectionView | null>;
  onRestore: () => void; onClose: () => void; onAsk: (id: QuestionId, opener: HTMLElement, kind: ModelState['kind']) => void;
}) {
  const [state, setState] = useState(() => restored?.state ?? startingView(initialKind));
  const [mode, setMode] = useState<Mode>(realisticEnabled ? restored?.mode ?? 'illustrative' : 'illustrative');
  const [offsets, setOffsets] = useState(restored?.offsets ?? neutralCamera);
  const [status, setStatus] = useState<'loading' | 'active' | 'static' | 'unavailable'>('loading');
  const [cycle, setCycle] = useState(0);
  const [touchCamera, setTouchCamera] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const fullscreenOpener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const instance = useRef<Model>(null);
  const gestures = useRef(new Map<number, { x: number; y: number }>());
  const changing = useRef(false);
  const current = useRef({ state, offsets });
  const pointerFrame = useRef(0);
  const pendingMovement = useRef<Partial<CameraOffsets>>({});

  function choosePart(selected: ElementId) { setState(previous => ({ ...previous, selected })); }

  const initialFocus = useRef(restored ? onRestore : () => heading.current?.focus({ preventScroll: true }));
  useEffect(() => { initialFocus.current(); }, []);
  useEffect(() => () => cancelAnimationFrame(pointerFrame.current), []);
  useEffect(() => {
    const stage = host.current;
    const panel = frame.current;
    if (!stage || !panel) return;
    const fullscreenChanged = () => {
      const active = document.fullscreenElement === panel;
      setExpanded(active);
      if (active) stage.focus();
      else fullscreenOpener.current?.focus();
    };
    const zoom = (event: WheelEvent) => {
      if (!instance.current || (document.activeElement !== stage && document.fullscreenElement !== panel) || event.ctrlKey || event.metaKey || event.deltaY === 0) return;
      event.preventDefault();
      setOffsets(previous => ({ ...previous, zoom: Math.max(.65, Math.min(2.8, previous.zoom * (event.deltaY < 0 ? 1.09 : .92))) }));
    };
    document.addEventListener('fullscreenchange', fullscreenChanged);
    stage.addEventListener('wheel', zoom, { passive: false });
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      stage.removeEventListener('wheel', zoom);
    };
  }, []);
  useEffect(() => {
    current.current = { state, offsets };
    viewRef.current = { state, offsets, mode };
    instance.current?.show(state, offsets);
  }, [state, offsets, mode, viewRef]);
  useEffect(() => {
    const stage = host.current;
    if (!stage) return;
    let active = true;
    let generation = 0;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = navigator as Navigator & { deviceMemory?: number; connection?: EventTarget & { saveData?: boolean } };
    function stop() { instance.current?.dispose(); instance.current = null; }
    async function load() {
      const requested = ++generation;
      const isCurrent = () => active && requested === generation;
      const failure = () => { if (isCurrent()) { stop(); setStatus('unavailable'); } };
      stop();
      if (preference.matches || connection.connection?.saveData || (connection.deviceMemory ?? 4) <= 2) {
        setStatus('static');
        return;
      }
      setStatus('loading');
      try {
        const { createModel } = await (mode === 'illustrative' ? import('./illustrative.mjs') : import('./realistic'));
        if (!isCurrent() || preference.matches || !stage) return;
        instance.current = createModel(stage, failure, choosePart);
        const { state: view, offsets: movement } = current.current;
        instance.current.show(view, movement);
        setStatus('active');
      } catch { failure(); }
    }
    const changed = () => { void load(); };
    preference.addEventListener('change', changed);
    connection.connection?.addEventListener('change', changed);
    void load();
    return () => {
      active = false;
      preference.removeEventListener('change', changed);
      connection.connection?.removeEventListener('change', changed);
      stop();
    };
  }, [mode, cycle]);

  const change = (values: Partial<ModelState>) => setState(previous => ({ ...previous, ...values }));
  function stage(chapter: ModelState['chapter']) {
    change({ chapter, preset: chapter === 'space' ? 'interior' : chapter === 'cost' ? 'plan' : 'aerial', roofOpen: chapter !== 'access', selected: undefined });
    setOffsets(neutralCamera);
  }
  function shift(by: Partial<CameraOffsets>) {
    setOffsets(previous => ({ yaw: previous.yaw + (by.yaw ?? 0), pitch: Math.max(-.65, Math.min(.85, previous.pitch + (by.pitch ?? 0))),
      zoom: Math.max(.65, Math.min(2.8, previous.zoom * (by.zoom ?? 1))),
      x: Math.max(-18, Math.min(18, previous.x + (by.x ?? 0))), z: Math.max(-18, Math.min(18, previous.z + (by.z ?? 0))) }));
  }
  function movePointer(by: Partial<CameraOffsets>) {
    const queued = pendingMovement.current;
    pendingMovement.current = { yaw: (queued.yaw ?? 0) + (by.yaw ?? 0), pitch: (queued.pitch ?? 0) + (by.pitch ?? 0),
      x: (queued.x ?? 0) + (by.x ?? 0), z: (queued.z ?? 0) + (by.z ?? 0), zoom: (queued.zoom ?? 1) * (by.zoom ?? 1) };
    if (pointerFrame.current) return;
    pointerFrame.current = requestAnimationFrame(() => {
      shift(pendingMovement.current);
      pendingMovement.current = {};
      pointerFrame.current = 0;
    });
  }
  function cameraKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.currentTarget !== event.target || status !== 'active') return;
    const map: Record<string, Partial<CameraOffsets>> = event.shiftKey ?
      { ArrowLeft: { x: -1 }, ArrowRight: { x: 1 }, ArrowUp: { z: -1 }, ArrowDown: { z: 1 } } :
      { ArrowLeft: { yaw: -.2 }, ArrowRight: { yaw: .2 }, ArrowUp: { pitch: .12 }, ArrowDown: { pitch: -.12 }, '+': { zoom: 1.14 }, '-': { zoom: .88 } };
    if (map[event.key]) { event.preventDefault(); shift(map[event.key]); }
    if (event.key === 'Home') { event.preventDefault(); setOffsets(neutralCamera); }
    if (event.key === 'Escape' && touchCamera && !expanded) { setTouchCamera(false); }
    if ((event.key.toLowerCase() === 'w' || event.key.toLowerCase() === 's') && (state.preset === 'interior' || state.preset === 'ground')) {
      event.preventDefault(); walk(event.key.toLowerCase() === 'w' ? 1 : -1);
    }
  }
  function walk(direction: number) {
    const angle = (state.preset === 'interior' ? 1.42 : .85) + offsets.yaw;
    shift({ x: -Math.sin(angle) * direction, z: -Math.cos(angle) * direction });
  }
  function pointerStart(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' && !touchCamera && !expanded) return;
    if (!gestures.current.size) changing.current = false;
    gestures.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const previous = gestures.current.get(event.pointerId);
    if (!previous) return;
    const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
    if (!changing.current && Math.hypot(dx, dy) < 6) return;
    changing.current = true;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    const partnerEntry = Array.from(gestures.current).find(([id]) => id !== event.pointerId);
    if (partnerEntry) {
      const [, partner] = partnerEntry;
      const before = Math.hypot(previous.x - partner.x, previous.y - partner.y);
      const after = Math.hypot(event.clientX - partner.x, event.clientY - partner.y);
      movePointer({ zoom: before > 4 ? after / before : 1, x: -dx * .025, z: -dy * .025 });
    } else if (event.shiftKey) movePointer({ x: -dx * .055, z: -dy * .055 });
    else movePointer({ yaw: -dx * .012, pitch: dy * .008 });
    gestures.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  const staticView = status !== 'active';
  const activePart = state.selected && parts[state.selected];
  return <div className="space-y-3 rounded-md border border-line bg-ivory p-3 sm:p-5" data-no-track>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 ref={heading} tabIndex={-1} className="font-display text-xl font-extrabold">Inspect the sample site</h3>
        <p className="text-sm text-stone">Illustrative 3D simulation. Actual site conditions may differ.</p></div>
      <button type="button" className="market-secondary" onClick={onClose}><X size={16} aria-hidden />Close inspection</button>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Property example">
      <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={state.kind === 'warehouse'} onClick={() => { change({ kind: 'warehouse' }); stage('access'); }}>Warehouse</button>
      <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={state.kind === 'plot'} onClick={() => { change({ kind: 'plot' }); stage('access'); }}>Industrial plot</button>
    </div>
    {state.kind === 'warehouse' && <div className="flex flex-wrap gap-2" role="group" aria-label="Inspection chapters">
      {chapters.map(([id, label]) => <button type="button" key={id} className="market-secondary aria-pressed:bg-sand" aria-pressed={state.chapter === id} onClick={() => stage(id)}>{label}</button>)}
    </div>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        <div ref={frame} className="inspection-frame relative aspect-[1.5] overflow-hidden rounded-md border border-line bg-sand">
          <div ref={host} tabIndex={staticView ? -1 : 0} role="region" aria-label="3D camera. Arrow keys orbit, Shift and arrows pan, plus and minus zoom. W and S move in the ground and interior views. Focus to use the wheel."
            data-camera-offsets={JSON.stringify(offsets)}
            className={`inspection-canvas absolute inset-0 focus-visible:outline-offset-[-5px] ${staticView ? 'pointer-events-none touch-auto' : touchCamera || expanded ? 'touch-none' : 'touch-pan-y'}`} onKeyDown={cameraKey}
            onPointerDown={pointerStart} onPointerMove={pointerMove} onPointerUp={event => gestures.current.delete(event.pointerId)}
            onPointerCancel={event => gestures.current.delete(event.pointerId)} onPointerLeave={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) gestures.current.delete(event.pointerId); }}
            onClickCapture={event => { if (changing.current) { event.stopPropagation(); changing.current = false; } }} />
          {staticView && <Image src={`/corridor/${diagram(state)}.svg`} alt="Static sample site diagram. The measured values are listed beside it." fill sizes="(min-width: 1024px) 55vw, 95vw" className="pointer-events-none object-contain" />}
          {expanded && <>
            <p className="pointer-events-none absolute bottom-3 left-3 max-w-[80%] rounded-sm bg-white px-2 py-1 text-xs text-graphite">Illustrative 3D simulation. Actual site conditions may differ.</p>
            <button type="button" className="market-secondary absolute right-3 top-3" onClick={() => void document.exitFullscreen()}>Exit fullscreen</button>
          </>}
          {touchCamera && !staticView && !expanded && <button type="button" className="market-secondary absolute right-2 top-2" onClick={() => setTouchCamera(false)}>Exit touch orbit</button>}
        </div>
        <p role="status" className="text-sm text-stone">{status === 'active' ? `${mode === 'realistic' ? 'Realistic' : 'Illustrative'} model active` : status === 'loading' ? 'Loading model…' : status === 'static' ? 'Static diagram is active for this device or motion preference.' : '3D is unavailable. The diagram and measured facts remain available.'}</p>
        {status === 'unavailable' && <button type="button" className="market-secondary" onClick={() => setCycle(value => value + 1)}>Retry 3D</button>}
        {!staticView && <button type="button" className="market-secondary inspection-touch-toggle" aria-pressed={touchCamera} onClick={() => setTouchCamera(value => !value)}>{touchCamera ? 'Allow page scrolling over model' : 'Enable touch orbit and pinch'}</button>}
        {fullscreenMessage && <p aria-live="polite" className="text-sm text-stone">{fullscreenMessage}</p>}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rendering mode">
          <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={mode === 'illustrative'} onClick={() => setMode('illustrative')}>Illustrative view</button>
          {realisticEnabled && <button type="button" className="market-secondary aria-pressed:bg-sand" aria-pressed={mode === 'realistic'} onClick={() => setMode('realistic')}>Realistic view</button>}
        </div>
        <p className="text-xs text-stone">{realisticEnabled ? 'Illustrative view uses less graphics processing. Open Realistic view to adjust lighting and walk through the sample.' : 'This preview uses the lightweight illustrative view.'}</p>
      </div>
      <div className="space-y-3">
        <Measurements state={state} />
        <p className="text-xs text-stone">Measurement labels mark sample dimensions. An outline identifies the selected element.</p>
        <div className="flex flex-wrap gap-2">
          {state.kind === 'plot' && <button type="button" className="market-secondary" onClick={() => change({ overlay: !state.overlay })}>{state.overlay ? 'Show total offered' : 'Show largest contiguous parcel'}</button>}
          {state.kind === 'warehouse' && state.chapter === 'space' && <button type="button" className="market-secondary" onClick={() => change({ overlay: !state.overlay })}>{state.overlay ? 'Show billed floor only' : 'Show usable area'}</button>}
          {state.kind === 'warehouse' && <button type="button" className="market-secondary" disabled={staticView} onClick={() => change({ roofOpen: !state.roofOpen })}>{state.roofOpen ? 'Restore roof' : 'Lift roof'}</button>}
          <button type="button" className="market-secondary" disabled={staticView} onClick={() => change({ measurements: !state.measurements })}>{state.measurements ? 'Hide measurements' : 'Show measurements'}</button>
        </div>
        <fieldset disabled={staticView} className="min-w-0 space-y-2">
          <legend className="text-sm font-bold">Camera</legend>
          <label className="market-label">Viewpoint<select className="market-field" value={state.preset} onChange={event => {
            const preset = event.target.value as CameraPreset;
            change(preset === 'interior' ? { preset, roofOpen: true } : { preset }); setOffsets(neutralCamera);
          }}>{cameraOptions.filter(({ value }) => state.kind === 'warehouse' || !['interior', 'dock'].includes(value)).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
          <div className="flex flex-wrap gap-1">
            <button type="button" className="market-icon" aria-label="Rotate left" onClick={() => shift({ yaw: -.28 })}>↶</button>
            <button type="button" className="market-icon" aria-label="Rotate right" onClick={() => shift({ yaw: .28 })}>↷</button>
            <button type="button" className="market-icon" aria-label="Zoom out" onClick={() => shift({ zoom: .86 })}><Minus size={16} /></button>
            <button type="button" className="market-icon" aria-label="Zoom in" onClick={() => shift({ zoom: 1.17 })}><Plus size={16} /></button>
            <button type="button" className="market-icon" aria-label="Reset camera" onClick={() => { change({ preset: 'aerial' }); setOffsets(neutralCamera); }}><RotateCcw size={16} /></button>
            <button type="button" ref={fullscreenOpener} className="market-icon" aria-label="Fullscreen model" onClick={() => {
              const panel = frame.current;
              if (!document.fullscreenEnabled || !panel?.requestFullscreen) { setFullscreenMessage('Fullscreen is unavailable in this browser. All controls work in the page.'); return; }
              setFullscreenMessage('');
              void panel.requestFullscreen().catch(() => setFullscreenMessage('Fullscreen could not open. All controls work in the page.'));
            }}><Maximize size={16} /></button>
          </div>
          {mode === 'realistic' && (state.preset === 'interior' || state.preset === 'ground') && <div className="flex flex-wrap gap-2" role="group" aria-label="Walk through the sample">
            <button type="button" className="market-secondary" onClick={() => walk(1)}>Walk forward</button>
            <button type="button" className="market-secondary" onClick={() => walk(-1)}>Walk back</button>
          </div>}
        </fieldset>
        {mode === 'realistic' && <fieldset disabled={staticView} className="min-w-0 space-y-2 border-t border-line pt-2">
          <legend className="text-sm font-bold">Simulated lighting</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="market-label">Time of day<select className="market-field" value={state.light} onChange={e => change({ light: e.target.value as ModelState['light'] })}>
              <option value="morning">Morning</option><option value="daylight">Daylight</option><option value="evening">Evening</option><option value="night">Night</option>
            </select></label>
            <label className="market-label">Shadow quality<select className="market-field" value={state.shadows} onChange={e => change({ shadows: e.target.value as ModelState['shadows'] })}>
              <option value="off">Off</option><option value="standard">Low</option><option value="high">High</option>
            </select></label>
          </div>
          <div className="flex flex-wrap gap-x-3 text-sm">
            {state.kind === 'warehouse' && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={state.interior} onChange={e => change({ interior: e.target.checked })} />Interior lights</label>}
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={state.exterior} onChange={e => change({ exterior: e.target.checked })} />Exterior lights</label>
          </div>
        </fieldset>}
      </div>
    </div>
    <div className="space-y-2 border-t border-line pt-3">
      <h4 className="font-bold">Inspect an element</h4>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Inspection elements">
        {(state.kind === 'warehouse' ? warehouseParts : landParts).map(id => <button type="button" key={id} data-inspection-part={id} className="market-secondary aria-pressed:bg-sand" aria-pressed={state.selected === id} onClick={() => choosePart(id)}>{parts[id][0]}</button>)}
      </div>
      {activePart && <div aria-live="polite" className="rounded-sm border border-line bg-white p-3">
        <p className="font-bold">{activePart[0]}</p><p className="text-sm text-stone">{activePart[1]}</p>
        {!listingKind || listingKind === state.kind
          ? <button type="button" className="market-secondary mt-2" onClick={event => onAsk(activePart[2], event.currentTarget, state.kind)}>Ask about this</button>
          : <p className="mt-2 text-sm text-stone">Switch back to this listing’s property type to draft a question.</p>}
      </div>}
      {state.kind === 'warehouse' && <div className="flex flex-wrap gap-2">
        <button type="button" className="market-secondary" disabled={state.chapter === 'access'} onClick={() => stage(state.chapter === 'cost' ? 'space' : 'access')}>Previous chapter</button>
        <button type="button" className="market-secondary" disabled={state.chapter === 'cost'} onClick={() => stage(state.chapter === 'access' ? 'space' : 'cost')}>Next chapter</button>
      </div>}
    </div>
  </div>;
}

