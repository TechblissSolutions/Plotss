export type ElementId = 'approach' | 'gate' | 'dock' | 'floor' | 'height' | 'power' | 'parking' | 'parcelWest' | 'parcelEast' | 'water';
export type CameraPreset = 'aerial' | 'ground' | 'interior' | 'dock' | 'truck' | 'plan';
export type ModelState = {
  kind: 'warehouse' | 'plot'; chapter: 'access' | 'space' | 'cost'; overlay: boolean;
  measurements: boolean; roofOpen: boolean; preset: CameraPreset; selected?: ElementId;
  light: 'morning' | 'daylight' | 'evening' | 'night'; interior: boolean; exterior: boolean; shadows: 'off' | 'standard' | 'high';
};
export type CameraOffsets = { yaw: number; pitch: number; zoom: number; x: number; z: number };
export const neutralCamera: CameraOffsets = { yaw: 0, pitch: 0, zoom: 1, x: 0, z: 0 };
export type InspectionView = { state: ModelState; offsets: CameraOffsets; mode: 'illustrative' | 'realistic' };
export type Model = {
  show: (state: ModelState, offsets: CameraOffsets) => void;
  dispose: () => void;
};
