import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

/**
 * The one place the site uses real 3D: five plates that separate as the
 * drawing scrolls in. Loaded only when the drawing is close to the viewport,
 * and never when reduced motion is set or the connection is slow; the SVG
 * drawing stays as the fallback.
 *
 * Flat paper plates with ink edges (jx blue on the first and last), seen from
 * a fixed drawing angle. No lights, no shadows, no textures.
 */

const INK = 0x14161a;
const JX = 0x2e7fb8;
const PAPER = 0xf5f6f5;
const COUNT = 5;
const SIZE = 3.4;
const THICK = 0.07;
const GAP_CLOSED = 0.14;
const GAP_OPEN = 0.98;

export type LayersStage = {
  dispose: () => void;
};

const ease = (p: number) => 1 - Math.pow(1 - p, 3);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function createLayers(
  host: HTMLElement,
  labels: HTMLElement[],
  progress: () => number,
  onFail?: () => void
): LayersStage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });

  const scene = new Scene();
  const rig = new Group();
  scene.add(rig);

  const geo = new BoxGeometry(SIZE, THICK, SIZE);
  const edges = new EdgesGeometry(geo);
  const disposables: { dispose: () => void }[] = [geo, edges];
  const plates: Group[] = [];

  for (let i = 0; i < COUNT; i++) {
    const accent = i === 0 || i === COUNT - 1;
    const face = new MeshBasicMaterial({
      color: PAPER,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const line = new LineBasicMaterial({ color: accent ? JX : INK });
    disposables.push(face, line);
    const plate = new Group();
    plate.add(new Mesh(geo, face), new LineSegments(edges, line));
    rig.add(plate);
    plates.push(plate);
  }

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const az = Math.PI / 4;
  const el = (28 * Math.PI) / 180;
  const dist = 20;
  camera.position.set(
    dist * Math.cos(el) * Math.sin(az),
    dist * Math.sin(el),
    dist * Math.cos(el) * Math.cos(az)
  );
  camera.lookAt(0, 0, 0);

  const half = 3.7;
  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  let target = 0;
  let current = 0;
  let pointer = 0;
  let pointerNow = 0;
  let visible = false;
  let raf = 0;
  let last = performance.now();

  // How far the plates should be apart, from the drawing's own position on
  // screen, so the separation plays while the reader is looking at it.
  const readProgress = () => {
    target = clamp(progress());
  };

  const corner = new Vector3();
  const place = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    plates.forEach((plate, i) => {
      const label = labels[i];
      if (!label) return;
      // The screen-rightmost corner of this plate.
      let bestX = -Infinity;
      let bestY = 0;
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        corner.set((sx * SIZE) / 2, plate.position.y, (sz * SIZE) / 2).applyMatrix4(rig.matrixWorld).project(camera);
        const px = (corner.x * 0.5 + 0.5) * w;
        if (px > bestX) {
          bestX = px;
          bestY = (-corner.y * 0.5 + 0.5) * h;
        }
      }
      label.style.transform = `translate(${bestX + 6}px, ${bestY - 8}px)`;
      label.style.opacity = String(clamp((current - 0.55) / 0.35));
    });
  };

  const frame = (now: number) => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    readProgress();
    current += (target - current) * Math.min(1, dt * 6);
    pointerNow += (pointer - pointerNow) * Math.min(1, dt * 4);

    const gap = GAP_CLOSED + (GAP_OPEN - GAP_CLOSED) * ease(current);
    plates.forEach((p, i) => {
      p.position.y = (i - (COUNT - 1) / 2) * -gap;
    });
    rig.rotation.y = pointerNow * 0.35 + Math.sin(now / 2600) * 0.055;
    rig.updateMatrixWorld(true);

    renderer.render(scene, camera);
    place();
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (raf || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting && !document.hidden;
      if (visible) start();
    },
    { rootMargin: "80px" }
  );
  io.observe(host);

  const onVis = () => {
    visible = !document.hidden;
    if (visible) start();
  };
  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    pointer = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
  };
  const onLeave = () => {
    pointer = 0;
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    onFail?.();
  };
  renderer.domElement.addEventListener("webglcontextlost", onLost, false);
  document.addEventListener("visibilitychange", onVis);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);

  // First paint: the plates stacked, exactly like the SVG underneath, so the
  // hand-over is invisible. From there they ease open on screen, wherever the
  // reader arrives from.
  readProgress();
  current = 0;
  rig.updateMatrixWorld(true);
  plates.forEach((p, i) => (p.position.y = (i - (COUNT - 1) / 2) * -GAP_CLOSED));
  renderer.render(scene, camera);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      visible = false;
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      renderer.domElement.removeEventListener("webglcontextlost", onLost, false);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
