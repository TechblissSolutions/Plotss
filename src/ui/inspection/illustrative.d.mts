import type { ElementId, Model } from './model-types';

export function createModel(parent: HTMLElement, unavailable: () => void, select: (id: ElementId) => void): Model;
