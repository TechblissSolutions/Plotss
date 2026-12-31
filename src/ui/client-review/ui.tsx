import { cn } from "./controls";
import type { ReactNode } from "react";


export type ViewProps = { query: string; section: string; resetQuery: () => void };

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow text-muted-foreground">{eyebrow}</p>
        <h1 className="display-2 mt-2">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function Metrics({ items }: { items: { label: string; value: ReactNode; note?: string }[] }) {
  return (
    <dl className="mt-6 grid grid-cols-2 gap-x-6 border-y border-line sm:grid-cols-4">
      {items.map((m) => (
        <div key={m.label} className="py-4">
          <dt className="eyebrow text-muted-foreground">{m.label}</dt>
          <dd className="num mt-2 text-2xl">{m.value}</dd>
          {m.note ? <p className="mt-1 text-xs text-muted-foreground">{m.note}</p> : null}
        </div>
      ))}
    </dl>
  );
}

/** A page region the sidebar can jump to. */
export function Block({ id, title, aside, className, children }: { id: string; title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className={cn("scroll-mt-28 outline-hidden", className)}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-2">
        <h2 id={`${id}-title`} className="text-base font-medium">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const DOT = { ok: "bg-verified", warn: "bg-caution", bad: "bg-destructive", idle: "bg-steel", key: "bg-signal" } as const;
export function Status({ tone, children }: { tone: keyof typeof DOT; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} aria-hidden />
      {children}
    </span>
  );
}

export function FilterTabs<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; label: string; count?: number }[] }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-5 overflow-x-auto">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "shrink-0 cursor-pointer border-b-2 py-1.5 text-sm transition-colors -outline-offset-2",
            value === o.id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
          {o.count !== undefined ? <span className="num ml-1.5 text-xs text-muted-foreground">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children, action, onAction }: { children: ReactNode; action?: string | undefined; onAction?: (() => void) | undefined }) {
  return (
    <p className="py-10 text-sm text-muted-foreground">
      {children}{" "}
      {action && onAction ? (
        <button type="button" onClick={onAction} className="cursor-pointer text-foreground underline underline-offset-4">
          {action}
        </button>
      ) : null}
    </p>
  );
}

export function Thumb({ src, className }: { src: string; className?: string }) {
  return <img src={src} alt="" loading="lazy" className={cn("h-16 w-24 shrink-0 object-cover", className)} />;
}

/** Slim labelled trend line. */
export function Trend({ points, label }: { points: number[]; label: string }) {
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? 100 / (points.length - 1) : 100;
  const path = points.map((p, i) => `${(i * step).toFixed(1)},${(26 - (p / max) * 24).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={label} className="h-12 w-full text-blue">
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export const keyAction = "bg-signal text-signal-foreground hover:bg-signal/90";
