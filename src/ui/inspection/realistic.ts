import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CameraOffsets, ElementId, Model, ModelState } from './model-types';

const lightSettings = {
  morning: [0xb8ccd5, 0xffcc98, 2.6, 1.45, -40, 23, 14],
  daylight: [0xc9d9df, 0xfff2d9, 3.3, 2.2, -25, 49, 21],
  evening: [0xbcb2b0, 0xffad74, 2.5, .8, 44, 16, -18],
  night: [0x182536, 0x99b8e0, .45, .33, -29, 35, -25],
} as const;

const views = {
  aerial: [.76, .65, 66, 0, 0, 0], ground: [.85, .16, 37, 0, 1.65, 2],
  interior: [1.42, .08, 8.5, -3, 1.65, .2], dock: [.13, .10, 12, -2, 1.6, 6],
  truck: [.4, .14, 13, -16, 1.2, 11], plan: [.01, 1.54, 57, 0, 0, 0],
} as const;

export function createModel(parent: HTMLElement, unavailable: () => void, select: (part: ElementId) => void): Model {
  const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio > 1 && parent.clientWidth >= 480, powerPreference: 'default' });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Interactive realistic industrial site simulation');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.enabled = true;
  const gl = renderer.getContext();
  const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const software = Boolean(rendererInfo && /SwiftShader|llvmpipe|software/i.test(gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)));
  const annotations = document.createElement('div');
  annotations.className = 'measurement-labels realistic-labels';
  annotations.setAttribute('aria-hidden', 'true');
  parent.append(canvas, annotations);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xc9d9df);
  scene.background = sky;
  const camera = new THREE.PerspectiveCamera(39, 1, .3, 230);
  const sun = new THREE.DirectionalLight(0xfff2d9, 3.3);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  sun.shadow.normalBias = .08;
  Object.assign(sun.shadow.camera, { left: -37, right: 37, top: 31, bottom: -31, near: 2, far: 130 });
  sun.shadow.camera.updateProjectionMatrix();
  const ambient = new THREE.HemisphereLight(0xd9e8fc, 0x98907a, 2.2);
  scene.add(sun, ambient);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const reflection = pmrem.fromScene(room, .07, .1, 50, { size: 32 });
  scene.environment = reflection.texture;
  room.dispose();
  pmrem.dispose();

  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = textureCanvas.height = 96;
  const paint = textureCanvas.getContext('2d')!;
  const grains = paint.createImageData(96, 96);
  for (let index = 0; index < grains.data.length; index += 4) {
    const grain = 150 + ((index * 193 ^ (index >> 2) * 2377) & 63);
    grains.data.set([grain, grain, grain, 255], index);
  }
  paint.putImageData(grains, 0, 0);
  const surface = new THREE.CanvasTexture(textureCanvas);
  surface.wrapS = surface.wrapT = THREE.RepeatWrapping;
  surface.repeat.set(5, 5);

  const material = (color: number, roughness: number, metalness = 0, roughSurface = false) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(roughSurface && { roughnessMap: surface }) });
  const asphalt = material(0x383d3d, .89, 0, true);
  const concrete = material(0xacada2, .81, 0, true);
  const floorMat = material(0xa2a7a5, .7, .06, true);
  const grass = material(0x657354, .95);
  const steel = material(0x60727b, .46, .58);
  const roofs = material(0x96a0a5, .52, .54);
  const dock = material(0x313d42, .6, .4);
  const glass = material(0x6b9aaa, .21, .51);
  const white = material(0xdfdfd0, .66);
  const trees = material(0x455d40, .91);
  const truckPaint = material(0xe4e1d8, .44, .17);
  const tyre = material(0x202420, .88);
  const yellow = material(0xc59c58, .66);
  const usable = material(0x829b77, .79);
  const parcel = material(0xa89662, .89);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const warehouseGroup = new THREE.Group(), plotGroup = new THREE.Group(), roof = new THREE.Group();
  const marks = new THREE.Group(), greenFloor = new THREE.Group(), selectedMeshes: THREE.Mesh[] = [];
  warehouseGroup.add(roof, greenFloor);
  scene.add(warehouseGroup, plotGroup, marks);

  function box(group: THREE.Object3D, mat: THREE.Material, width: number, height: number, depth: number,
    x: number, y: number, z: number, element?: ElementId): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    mesh.castShadow = height > .3;
    mesh.receiveShadow = true;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    if (element) { mesh.userData.element = element; selectedMeshes.push(mesh); }
    group.add(mesh);
    return mesh;
  }

  function boxes(group: THREE.Object3D, mat: THREE.Material, size: [number, number, number], positions: number[][], rotation = 0) {
    const batch = new THREE.InstancedMesh(geometry, mat, positions.length);
    const transform = new THREE.Object3D();
    transform.scale.set(...size);
    transform.rotation.x = rotation;
    positions.forEach(([x, y, z], index) => {
      transform.position.set(x, y, z);
      transform.updateMatrix();
      batch.setMatrixAt(index, transform.matrix);
    });
    batch.receiveShadow = true;
    group.add(batch);
  }

  box(scene, grass, 80, .4, 66, 0, -.29, 0);
  box(scene, concrete, 49, .12, 35, 2, -.04, 0);
  box(scene, asphalt, 64, .08, 5.4, 0, .035, 17, 'approach');
  box(scene, asphalt, 3.38, .09, 30, -18.3, .04, 0, 'approach');
  boxes(scene, white, [1.6, .012, .08], Array.from({ length: 20 }, (_, i) => [-30 + i * 3, .09, 17]));
  boxes(scene, white, [.08, .012, 1.2], Array.from({ length: 11 }, (_, i) => [-18.3, .095, -14 + i * 2.7]));
  for (const x of [-20.1, -16.55]) box(scene, steel, .22, 1.5, .22, x, .75, 8, 'gate');
  const crownGeometry = new THREE.IcosahedronGeometry(1.4, 1);
  for (const [x, z] of [[-30,-17],[-30,-7],[-29,4],[26,-17],[29,-9],[29,1],[30,9],[18,-20],[-22,-23],[-10,-24],[7,-24]]) {
    box(scene, parcel, .26, 1.7, .27, x, .85, z);
    const crown = new THREE.Mesh(crownGeometry, trees);
    crown.position.set(x, 2.35, z);
    crown.scale.set(.95, 1.3, .9);
    crown.castShadow = true;
    scene.add(crown);
  }

  box(warehouseGroup, floorMat, 26, .18, 12, 0, .13, 0, 'floor');
  box(greenFloor, usable, 23.4, .025, 11.9, -1.3, .24, 0, 'floor');
  boxes(warehouseGroup, yellow, [22, .008, .06], [[0, .266, -2], [0, .266, 2]]);
  boxes(warehouseGroup, white, [1.35, .008, .06], Array.from({ length: 9 }, (_, i) => [-10 + i * 2.5, .266, 0]));
  const walls = new THREE.Group();
  warehouseGroup.add(walls);
  box(walls, steel, 26, 3.9, .24, 0, 2.1, -6, 'height');
  for (const x of [-12.9, 12.9]) {
    box(walls, steel, .22, 3.9, 12, x, 2.1, 0);
    for (const z of [-4.4, -2.2, 0, 2.2, 4.4]) box(walls, glass, .08, .65, 1.55, x + Math.sign(x) * .15, 3.25, z);
  }
  box(walls, steel, 26, 3.8, .17, 0, 2.05, 5.9);
  const shutterSlats = [];
  for (let bay = 0; bay < 5; bay++) {
    const x = -9.6 + bay * 4.8;
    box(warehouseGroup, concrete, 3.6, .19, 1.4, x, .13, 6.55, 'dock');
    box(walls, dock, 2.8, 2.65, .16, x, 1.48, 6.01, 'dock');
    for (let y = .45; y < 2.55; y += .22) shutterSlats.push([x, y, 6.13]);
    for (const offset of [-1.48, 1.48]) box(warehouseGroup, yellow, .15, .65, .16, x + offset, .52, 6.4);
  }
  boxes(walls, steel, [2.74, .025, .045], shutterSlats);
  for (const x of [-11, -5, 1, 7, 11]) {
    for (const z of [-4.75, 4.75]) box(warehouseGroup, steel, .19, 3.8, .19, x, 2.1, z, 'height');
    box(warehouseGroup, steel, .13, .18, 9.55, x, 3.92, 0);
    box(roof, roofs, .12, .1, 12.5, x, 4.77, 0);
  }
  for (const side of [-1, 1]) {
    const roofPlane = box(roof, roofs, 26.8, .16, 6.6, 0, 4.61, 3.2 * side);
    roofPlane.rotation.x = .19 * side;
    roofPlane.updateMatrix();
    boxes(roof, steel, [.035, .11, 6.65], Array.from({ length: 49 }, (_, i) => [-13 + i * .54, 4.7, 3.2 * side]), .19 * side);
  }
  box(warehouseGroup, dock, 1.5, 1.2, .65, -14.25, .68, -3, 'power');
  for (const x of [-8, -4, 0, 4, 8]) box(warehouseGroup, white, .09, .012, 2.8, x, .065, 12, 'parking');
  const wheelGeometry = new THREE.CylinderGeometry(.24, .24, 1, 12).rotateX(Math.PI / 2);
  for (const [x, z] of [[-9, 9.1], [3, 10.5]]) {
    box(warehouseGroup, truckPaint, 3.5, 1.3, 1.48, x, 1, z);
    box(warehouseGroup, steel, 1.27, 1.27, 1.43, x + 2.4, .95, z);
    box(warehouseGroup, glass, .11, .31, 1.2, x + 3.06, 1.28, z);
    for (const axle of [-1.15, 1.2, 2.6]) for (const side of [-1, 1]) {
      const wheel = box(warehouseGroup, tyre, .47, .48, .23, x + axle, .31, z + side * .76);
      wheel.geometry = wheelGeometry;
      wheel.scale.set(1, 1, .23);
      wheel.updateMatrix();
    }
  }
  const parcels = [-7.5, 9.5].map(x => {
    const id = x < 0 ? 'parcelWest' : 'parcelEast';
    const surface = box(plotGroup, parcel, 11, .11, 15, x, .1, -2.5, id);
    for (const offset of [-5.5, 5.5]) box(plotGroup, yellow, .08, .08, 15, x + offset, .19, -2.5);
    for (const offset of [-7.5, 7.5]) box(plotGroup, yellow, 11, .08, .08, x, .19, -2.5 + offset);
    return surface;
  });
  box(plotGroup, dock, 21, .12, .42, 2, .08, 7, 'water');
  box(plotGroup, steel, 1.8, 1.1, 1.2, 17, .62, -10, 'power');
  const roadMark = box(marks, yellow, .13, .015, 5.4, 6.5, .117, 17);
  const gateMark = box(marks, yellow, 3.38, .015, .13, -18.3, .12, 8.4);
  const floorMark = box(marks, yellow, 26, .018, .09, 0, .28, -6.3);

  const indoorLights = [-8, 0, 8].map(x => {
    const light = new THREE.PointLight(0xffefdb, 0, 15, 2);
    light.position.set(x, 3.8, 0);
    warehouseGroup.add(light);
    const fixture = material(0xf0eee3, .6);
    fixture.emissive.setHex(0xffe1ad);
    fixture.emissiveIntensity = 0;
    box(warehouseGroup, fixture, 1.1, .1, .17, x, 3.9, 0);
    return { light, fixture };
  });
  const outdoorLights = [-12, 12].map(x => {
    const light = new THREE.SpotLight(0xffe2bb, 0, 27, .75, .32);
    light.position.set(x, 5.1, 9);
    light.target.position.set(x, .1, 13);
    const fixture = material(0xc8c9bd, .55);
    fixture.emissive.setHex(0xffe1ad);
    fixture.emissiveIntensity = 0;
    box(scene, steel, .15, 5.1, .15, x, 2.55, 9);
    box(scene, fixture, .44, .16, .33, x, 5.1, 9);
    scene.add(light, light.target);
    return { light, fixture };
  });

  const outlineBounds = new THREE.Box3();
  const outline = new THREE.Box3Helper(outlineBounds, 0xd99b54);
  scene.add(outline);
  outline.visible = false;
  const ray = new THREE.Raycaster();
  const hitPoint = new THREE.Vector2();
  const activeParts = () => selectedMeshes.filter(mesh => !(warehouseGroup.visible === false && mesh.parent !== plotGroup && mesh.parent !== scene) &&
    !(plotGroup.visible === false && mesh.parent === plotGroup) && (walls.visible || mesh.parent !== walls) && (greenFloor.visible || mesh.parent !== greenFloor));

  const destination = new THREE.Vector3(), target = new THREE.Vector3(), look = new THREE.Vector3();
  const desiredSky = new THREE.Color(), desiredSun = new THREE.Color(), sunPosition = new THREE.Vector3();
  let nextRoof = 0, nextSun = 3.3, nextAmbient = 2.2, frame = 0, visible = true, alive = true, first = true;
  let samples: number[] = [], previousFrame = 0, animatingUntil = 0;
  let lastState: ModelState | undefined;
  let moving = false;
  let slowFrames = 0;
  let compact = software;
  let renderWidth = 0, renderHeight = 0, renderRatio = 0;
  let activeLight: ModelState['light'] = 'daylight';
  let activePreset: ModelState['preset'] = 'aerial';
  let selectedShadows: ModelState['shadows'] = 'standard';
  let selectedFixtures = '';
  let shadowKey = '', shadowDirty = true;
  let viewportWidth = 0, viewportHeight = 0;
  let annotationKey = '';
  let labels: { point: THREE.Vector3; element: HTMLSpanElement }[] = [];
  const projected = new THREE.Vector3();
  let insideLight = 0, outsideLight = 0;

  function constrainCamera(position: THREE.Vector3) {
    if (activePreset === 'interior') {
      position.x = THREE.MathUtils.clamp(position.x, -11.5, 11.5);
      position.z = THREE.MathUtils.clamp(position.z, -5.1, 5.1);
      position.y = THREE.MathUtils.clamp(position.y, 1.45, 3.2);
    } else if (warehouseGroup.visible && position.y < 5.3 && Math.abs(position.x) < 14 && Math.abs(position.z) < 7) {
      if (14 - Math.abs(position.x) < 7 - Math.abs(position.z)) position.x = position.x < 0 ? -14 : 14;
      else position.z = position.z < 0 ? -7 : 7;
    }
  }

  function draw(now: number) {
    frame = 0;
    if (!alive || !visible) return;
    if (viewportWidth === 0 || viewportHeight === 0) resize();
    const elapsed = now - (previousFrame || now);
    const mix = now >= animatingUntil ? 1 : 1 - Math.exp(-Math.max(16, elapsed) / 85);
    if (moving) {
      camera.position.lerp(destination, mix);
      constrainCamera(camera.position);
      look.lerp(target, mix);
      camera.lookAt(look);
    }
    sky.lerp(desiredSky, mix);
    sun.color.lerp(desiredSun, mix);
    sun.position.lerp(sunPosition, mix);
    sun.intensity = THREE.MathUtils.lerp(sun.intensity, nextSun, mix);
    ambient.intensity = THREE.MathUtils.lerp(ambient.intensity, nextAmbient, mix);
    roof.position.y = THREE.MathUtils.lerp(roof.position.y, nextRoof, mix);
    for (const { light, fixture } of indoorLights) {
      light.intensity = THREE.MathUtils.lerp(light.intensity, insideLight, mix);
      fixture.emissiveIntensity = light.intensity / 52;
    }
    for (const { light, fixture } of outdoorLights) {
      light.intensity = THREE.MathUtils.lerp(light.intensity, outsideLight, mix);
      fixture.emissiveIntensity = light.intensity / 78;
    }
    if (shadowDirty && (mix === 1 || !sun.shadow.map) && (selectedShadows !== 'off' || !sun.shadow.map)) {
      sun.shadow.needsUpdate = true;
      shadowDirty = mix !== 1;
    }
    renderer.render(scene, camera);
    let lastX = -1000, lastY = -1000;
    for (const { point, element } of labels) {
      projected.copy(point).project(camera);
      element.hidden = Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1;
      if (element.hidden) continue;
      const inset = Math.min(88, viewportWidth * .27);
      const x = THREE.MathUtils.clamp((projected.x + 1) * viewportWidth / 2, inset, viewportWidth - inset);
      let y = THREE.MathUtils.clamp((1 - projected.y) * viewportHeight / 2, 30, viewportHeight - 5);
      if (Math.abs(x - lastX) < 155 && Math.abs(y - lastY) < 25) y = lastY > 57 ? lastY - 26 : lastY + 26;
      const transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -114%)`;
      if (element.style.transform !== transform) element.style.transform = transform;
      lastX = x; lastY = y;
    }
    if (previousFrame) samples.push(Math.round(elapsed * 10) / 10);
    if (!compact && previousFrame && mix < 1) {
      slowFrames = elapsed > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames >= 5) { compact = true; resize(); adjustShadows(); }
    }
    previousFrame = now;
    if (mix < 1) schedule();
    else {
      parent.dataset.frameMs = JSON.stringify(samples.slice(-60));
      parent.dataset.lighting = activeLight;
      parent.dataset.preset = activePreset;
      parent.dataset.shadows = selectedShadows;
      parent.dataset.fixtures = selectedFixtures;
      parent.dataset.drawCalls = String(renderer.info.render.calls);
      parent.dataset.quality = compact ? 'optimized' : 'standard';
      parent.dataset.shadowPixels = String(selectedShadows === 'off' ? 0 : sun.shadow.mapSize.width);
      moving = false;
      samples = []; previousFrame = 0;
    }
  }
  function schedule() {
    if (alive && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function adjustShadows() {
    const size = selectedShadows === 'high' ? 1024 : compact ? 256 : 512;
    // Keep the same buffer budget while reducing per-pixel shadow filtering on software renderers.
    const filter = software && selectedShadows !== 'high' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    sun.shadow.intensity = selectedShadows === 'off' ? 0 : 1;
    if (renderer.shadowMap.type !== filter || (sun.shadow.mapSize.width !== size && selectedShadows !== 'off')) {
      renderer.shadowMap.type = filter;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      shadowDirty = true;
    }
  }
  function resize() {
    if (!parent.clientWidth || !parent.clientHeight) return;
    viewportWidth = parent.clientWidth;
    viewportHeight = parent.clientHeight;
    camera.aspect = viewportWidth / viewportHeight;
    camera.fov = activePreset === 'interior' ? 56 : camera.aspect < 1.4 ? 46 : 39;
    camera.updateProjectionMatrix();
    const budget = compact ? (viewportWidth < 480 ? 115_000 : 195_000) : 640_000;
    const ratio = Math.min(window.devicePixelRatio, viewportWidth < 480 ? 1 : 1.35, Math.sqrt(budget / (viewportWidth * viewportHeight)));
    if (viewportWidth === renderWidth && viewportHeight === renderHeight && ratio === renderRatio) return;
    renderWidth = viewportWidth; renderHeight = viewportHeight; renderRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(viewportWidth, viewportHeight, false);
    schedule();
  }
  const resized = new ResizeObserver(resize);
  const intersected = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
    else { cancelAnimationFrame(frame); frame = 0; previousFrame = 0; }
  });
  resized.observe(parent);
  intersected.observe(parent);
  resize();
  const visibility = () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; previousFrame = 0; }
    else schedule();
  };
  document.addEventListener('visibilitychange', visibility);

  const lost = (event: Event) => { event.preventDefault(); unavailable(); };
  const click = (event: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    hitPoint.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(hitPoint, camera);
    const hit = ray.intersectObjects(activeParts(), false)[0];
    if (hit) select(hit.object.userData.element as ElementId);
  };
  canvas.addEventListener('click', click);
  canvas.addEventListener('webglcontextlost', lost);

  return {
    show(state: ModelState, offsets: CameraOffsets) {
      const currentPreset = state.preset;
      const inside = currentPreset === 'interior';
      const cut = (activePreset === 'interior') !== inside;
      activePreset = currentPreset;
      if (cut) {
        camera.fov = inside ? 56 : camera.aspect < 1.4 ? 46 : 39;
        camera.updateProjectionMatrix();
      }
      if (lastState !== state) {
        lastState = state;
        warehouseGroup.visible = state.kind === 'warehouse';
        plotGroup.visible = !warehouseGroup.visible;
        greenFloor.visible = state.overlay && (state.roofOpen || state.chapter !== 'access');
        walls.visible = !state.roofOpen || inside;
        roof.visible = state.chapter !== 'cost' || !state.roofOpen;
        nextRoof = state.roofOpen ? 6.25 : 0;
        marks.visible = state.measurements;
        roadMark.visible = gateMark.visible = plotGroup.visible || state.chapter === 'access';
        floorMark.visible = warehouseGroup.visible && state.chapter !== 'access';
        parcels[0].material = state.overlay ? usable : parcel;
        const annotationsVisible = state.measurements && !(inside && state.chapter === 'access') &&
          !(state.kind === 'warehouse' && state.chapter !== 'access' && !inside && !state.roofOpen);
        const labelKey = [state.kind, state.chapter, state.overlay, annotationsVisible].join(':');
        if (labelKey !== annotationKey) {
          annotationKey = labelKey;
          const markers: [string, number, number][] = !annotationsVisible ? [] : state.kind === 'plot' ?
            [['Parcel A · 1,200 m²', -7.5, -2.5], ['Parcel B · 1,200 m²', 9.5, -2.5]] : state.chapter === 'access' ?
              [['7.5 m bottleneck', -18.3, 8.4], ['12 m road', 6.5, 17]] :
              [[state.chapter === 'space' && state.overlay ? '18,000 sq ft usable' : '20,000 sq ft billed', 0, -2]];
          labels = markers.map(([text, x, z]) => {
            const element = document.createElement('span');
            element.textContent = text;
            return { point: new THREE.Vector3(x, .3, z), element };
          });
          annotations.replaceChildren(...labels.map(label => label.element));
        }
        outline.visible = false;
        if (state.selected) {
          const part = activeParts().find(mesh => mesh.userData.element === state.selected);
          if (part) { outlineBounds.setFromObject(part).expandByScalar(.09); outline.visible = true; }
        }
        const [background, temperature, intensity, fill, sx, sy, sz] = lightSettings[state.light];
        activeLight = state.light;
        desiredSky.setHex(background);
        desiredSun.setHex(temperature);
        sunPosition.set(sx, sy, sz);
        nextSun = intensity;
        nextAmbient = fill;
        scene.environmentIntensity = state.light === 'night' ? .14 : .55;
        selectedShadows = state.shadows;
        selectedFixtures = [warehouseGroup.visible && state.interior ? 'interior' : '', state.exterior ? 'exterior' : ''].filter(Boolean).join(' ');
        const nextShadowKey = [state.kind, state.roofOpen, roof.visible, inside, state.light, state.shadows].join(':');
        if (nextShadowKey !== shadowKey) { shadowKey = nextShadowKey; shadowDirty = true; }
        adjustShadows();
        insideLight = warehouseGroup.visible && state.interior ? 52 : 0;
        outsideLight = state.exterior ? 78 : 0;
      }
      const [azimuth, elevation, radius, x, y, z] = views[currentPreset];
      const yaw = azimuth + offsets.yaw, pitch = Math.max(.04, Math.min(1.55, elevation + offsets.pitch));
      const range = radius / offsets.zoom;
      const prevX = destination.x, prevY = destination.y, prevZ = destination.z;
      const prevTargetX = target.x, prevTargetY = target.y, prevTargetZ = target.z;
      target.set(x + offsets.x, y, z + offsets.z);
      if (inside) {
        target.x = THREE.MathUtils.clamp(target.x, -8, 8);
        target.z = THREE.MathUtils.clamp(target.z, -3.9, 2.2);
      }
      destination.set(Math.sin(yaw) * Math.cos(pitch) * range, Math.sin(pitch) * range, Math.cos(yaw) * Math.cos(pitch) * range).add(target);
      constrainCamera(destination);
      moving ||= first || cut || destination.x !== prevX || destination.y !== prevY || destination.z !== prevZ ||
        target.x !== prevTargetX || target.y !== prevTargetY || target.z !== prevTargetZ;
      if (cut) { camera.position.copy(destination); look.copy(target); }
      animatingUntil = first ? 0 : performance.now() + 420;
      first = false;
      schedule();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(frame);
      resized.disconnect();
      intersected.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('click', click);
      canvas.removeEventListener('webglcontextlost', lost);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return;
        if (object instanceof THREE.InstancedMesh) object.dispose();
        geometries.add(object.geometry);
        for (const item of Array.isArray(object.material) ? object.material : [object.material]) materials.add(item);
      });
      geometries.forEach(item => item.dispose());
      materials.forEach(item => item.dispose());
      sun.shadow.dispose();
      reflection.dispose();
      surface.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      annotations.remove();
    },
  };
}
