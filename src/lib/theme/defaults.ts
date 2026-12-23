import type { Paint, ThemeSettings } from "./types";

const solid = (color: string): Paint => ({ mode: "solid", color, to: color, angle: 135 });

export const DEFAULT_THEME: ThemeSettings = {
  colors: {
    graphite: solid("#182923"),
    clay: solid("#A83C17"),
    trust: solid("#154A40"),
    ivory: solid("#F7F6F1"),
    signal: solid("#C8FF4D"),     // AI brand accent — keeps its role as "AI-generated" marker
    stone: solid("#485B53"),
    moss: solid("#245E4D"),
    line: solid("#D5DDD6"),
  },
  typography: {
    headingFont: "Manrope",       // Premium geometric sans — confident, modern, pairs with Inter
    bodyFont: "Inter",
    dataFont: "Inter Tight",
    headingWeight: 700,           // Manrope 700 — strong, clean display weight
    bodyWeight: 400,
    baseSize: 16,
    bodyLineHeight: 1.6,
    headingLineHeight: 1.1,
    headingTracking: -0.025,      // Slightly tighter than before — Manrope reads well at this level
    scaleRatio: 1.25,
  },
  ui: {
    radius: 11,
    borderWidth: 1,
    containerWidth: 1320,
    sectionSpacing: 72,
    shadow: "soft",
  },
};

/** Curated Google Fonts the super admin can pick from (name -> fallback stack + axis spec). */
export const FONT_OPTIONS: Record<string, { stack: string; axis: string }> = {
  Fraunces: { stack: "serif", axis: "opsz,wght@9..144,300..900" },
  "Playfair Display": { stack: "serif", axis: "wght@400..900" },
  "DM Serif Display": { stack: "serif", axis: "wght@400" },
  Lora: { stack: "serif", axis: "wght@400..700" },
  Inter: { stack: "sans-serif", axis: "wght@300..800" },
  "Inter Tight": { stack: "sans-serif", axis: "wght@300..800" },
  "DM Sans": { stack: "sans-serif", axis: "wght@300..800" },
  Manrope: { stack: "sans-serif", axis: "wght@300..800" },
  "Plus Jakarta Sans": { stack: "sans-serif", axis: "wght@300..800" },
  Poppins: { stack: "sans-serif", axis: "wght@300;400;500;600;700" },
  "Space Grotesk": { stack: "sans-serif", axis: "wght@300..700" },
  "IBM Plex Sans": { stack: "sans-serif", axis: "wght@300;400;500;600;700" },
};
