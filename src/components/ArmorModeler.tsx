import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Play, Download, Save, RefreshCw } from "lucide-react";

type ArmorPreset = {
  id: string;
  name: string;
  shell: string;
  plate: string;
  dark: string;
  energy: string;
};

const PRESETS: ArmorPreset[] = [
  { id: "MK-III", name: "MK-III · CLASSIC RED & GOLD", shell: "#9e1b30", plate: "#c08a2e", dark: "#14181f", energy: "#22d3ee" },
  { id: "HULKBUSTER", name: "MK-XLIV · HULKBUSTER", shell: "#a61e32", plate: "#c9973f", dark: "#111827", energy: "#38bdf8" },
  { id: "WAR-MACHINE", name: "WAR MACHINE · MK-II", shell: "#232a35", plate: "#7a1f24", dark: "#0b0e13", energy: "#fbbf24" },
  { id: "STEALTH", name: "STEALTH SUIT · MK-42", shell: "#1c2534", plate: "#46536a", dark: "#0a0e14", energy: "#22d3ee" },
  { id: "NANOTECH", name: "MK-LXXXV · NANOTECH", shell: "#9e1b30", plate: "#c9973f", dark: "#14181f", energy: "#38bdf8" },
  { id: "DRAGON", name: "DRAGON SLAYER · COMICS", shell: "#6e1420", plate: "#a85b14", dark: "#0a0c10", energy: "#f59e0b" },
];

type BuildState = {
  preset: ArmorPreset;
  shell: string;
  plate: string;
  dark: string;
  energy: string;
  reactor: boolean;
  thrusters: boolean;
  bulkJitter: number;
};

const DEFAULT_STATE: BuildState = {
  preset: PRESETS[0],
  shell: PRESETS[0].shell,
  plate: PRESETS[0].plate,
  dark: PRESETS[0].dark,
  energy: PRESETS[0].energy,
  reactor: true,
  thrusters: true,
  bulkJitter: 1,
};

// Procedural panel-line / scratch textures so surfaces read as painted metal, not plastic
function makePanelTextures() {
  const S = 512;
  const rc = document.createElement("canvas");
  rc.width = rc.height = S;
  const bc = document.createElement("canvas");
  bc.width = bc.height = S;
  const r = rc.getContext("2d")!;
  const b = bc.getContext("2d")!;
  r.fillStyle = "#5f5f5f";
  r.fillRect(0, 0, S, S);
  b.fillStyle = "#7f7f7f";
  b.fillRect(0, 0, S, S);
  // Panel rectangles with rivets
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const w = 60 + Math.random() * 180;
    const h = 40 + Math.random() * 140;
    r.strokeStyle = "rgba(190,190,190,0.55)";
    r.lineWidth = 2;
    r.strokeRect(x, y, w, h);
    b.strokeStyle = "rgba(40,40,40,0.7)";
    b.lineWidth = 2;
    b.strokeRect(x, y, w, h);
    r.fillStyle = "rgba(205,205,205,0.85)";
    b.fillStyle = "rgba(30,30,30,0.85)";
    for (let rx = x + 8; rx < x + w - 4; rx += 16) {
      r.beginPath();
      r.arc(rx, y + 5, 1.6, 0, 7);
      r.fill();
      b.beginPath();
      b.arc(rx, y + 5, 1.6, 0, 7);
      b.fill();
    }
  }
  // Scratches
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const a = Math.random() * Math.PI;
    const l = 8 + Math.random() * 50;
    r.strokeStyle = `rgba(175,175,175,${0.15 + Math.random() * 0.3})`;
    r.lineWidth = 1;
    r.beginPath();
    r.moveTo(x, y);
    r.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    r.stroke();
    b.strokeStyle = "rgba(60,60,60,0.35)";
    b.lineWidth = 1;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    b.stroke();
  }
  // Smudge blotches
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const rad = 30 + Math.random() * 80;
    const g = r.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(150,150,150,0.10)");
    g.addColorStop(1, "rgba(150,150,150,0)");
    r.fillStyle = g;
    r.beginPath();
    r.arc(x, y, rad, 0, 7);
    r.fill();
  }
  const roughTex = new THREE.CanvasTexture(rc);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
  const bumpTex = new THREE.CanvasTexture(bc);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  return { roughTex, bumpTex };
}

export default function ArmorModeler() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<BuildState>(DEFAULT_STATE);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const stageRef = useRef<THREE.Group | null>(null);
  const frameRef = useRef<number>(0);
  const rotRef = useRef({ x: 0, y: 0.35, tx: 0, ty: 0.35 });

  const colors = useMemo(() => [state.shell, state.plate, state.dark, state.energy], [state.shell, state.plate, state.dark, state.energy]);

  const fitCamera = useCallback(() => {
    const camera = cameraRef.current;
    const group = groupRef.current;
    const element = host.current;
    if (!camera || !group || !element) return;
    const box = new THREE.Box3().setFromObject(group);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const fitH = size.y / (2 * Math.tan(fov / 2));
    const fitW = size.x / (2 * Math.tan(fov / 2) * camera.aspect);
    const dist = Math.max(fitH, fitW) * 1.22;
    const dir = new THREE.Vector3(0.32, 0.16, 1).normalize();
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.lookAt(center);
    camera.near = dist / 100;
    camera.far = dist * 100;
    camera.updateProjectionMatrix();
  }, []);

  const buildArmor = useCallback(
    (s: BuildState) => {
      const scene = sceneRef.current;
      const group = groupRef.current;
      const stage = stageRef.current;
      if (!scene || !group || !stage) return;

      const disposeObj = (o: THREE.Object3D) => {
        o.traverse((n) => {
          if (n instanceof THREE.Mesh) {
            n.geometry.dispose();
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            mats.forEach((m) => {
              const mm = m as THREE.MeshPhysicalMaterial;
              mm.roughnessMap?.dispose();
              mm.bumpMap?.dispose();
              m.dispose();
            });
          }
        });
      };
      while (group.children.length) {
        const c = group.children[0];
        group.remove(c);
        disposeObj(c);
      }
      while (stage.children.length) {
        const c = stage.children[0];
        stage.remove(c);
        disposeObj(c);
      }

      const [shellC, plateC, darkC, energyC] = colors;
      const { roughTex, bumpTex } = makePanelTextures();

      // Sculpted body material — vertex colours carry the paint zones
      const bodyMat = new THREE.MeshPhysicalMaterial({
        vertexColors: true, metalness: 0.85, roughness: 1.0,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.35,
        clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.9,
      });
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: shellC, metalness: 0.85, roughness: 1.0,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.35,
        clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.9,
      });
      const shellDS = shellMat.clone();
      shellDS.side = THREE.DoubleSide;
      const plateMat = new THREE.MeshPhysicalMaterial({
        color: plateC, metalness: 1.0, roughness: 0.85,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.3,
        clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 1.15,
      });
      const plateDS = plateMat.clone();
      plateDS.side = THREE.DoubleSide;
      const darkMat = new THREE.MeshStandardMaterial({
        color: darkC, metalness: 0.75, roughness: 1.2,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.3, envMapIntensity: 0.7,
      });
      const darkDS = darkMat.clone();
      darkDS.side = THREE.DoubleSide;
      const edgeMat = new THREE.MeshStandardMaterial({ color: "#0c0d10", metalness: 0.8, roughness: 0.45 });
      const reactorMat = new THREE.MeshBasicMaterial({ color: energyC });
      const glowMat = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.18, side: THREE.DoubleSide });

      const cShell = new THREE.Color(shellC);
      const cPlate = new THREE.Color(plateC);
      const cDark = new THREE.Color(darkC);

      const addTo = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) =>
        addTo(group, geometry, material, position, rotation);
      const ball = (parent: THREE.Object3D, radius: number, material: THREE.Material, position: [number, number, number], scale: [number, number, number] = [1, 1, 1]) => {
        const mesh = addTo(parent, new THREE.SphereGeometry(radius, 48, 32), material, position);
        mesh.scale.set(...scale);
        return mesh;
      };

      const id = s.preset.id;
      const hulk = id === "HULKBUSTER";
      const war = id === "WAR-MACHINE";
      const dragon = id === "DRAGON";
      const bulk = (hulk ? 1.45 : war ? 1.15 : 1) * s.bulkJitter;
      const limbR = hulk ? 1.5 : war ? 1.2 : 1;
      const sx = 1.15 * bulk;
      const sz = 0.78 * bulk;

      // ---- Stage: shadow-catching floor disc + display ring ----
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(0.85, 64),
        new THREE.MeshStandardMaterial({ color: "#0a141f", roughness: 0.95, metalness: 0 })
      );
      floor.position.set(0, -1.16, 0);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      stage.add(floor);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.012, 10, 96),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.5 })
      );
      ring.position.set(0, -1.155, 0);
      ring.rotation.x = Math.PI / 2;
      stage.add(ring);

      // ---- TORSO: custom lofted shell with sculpted pecs, abs ripple and painted zones ----
      const buildTorso = () => {
        const profile: [number, number][] = [
          [0.08, 0.17], [0.14, 0.24], [0.24, 0.265], [0.36, 0.255], [0.48, 0.24],
          [0.6, 0.255], [0.74, 0.285], [0.9, 0.32], [1.05, 0.35], [1.18, 0.365],
          [1.3, 0.35], [1.38, 0.3], [1.44, 0.22], [1.48, 0.12],
        ];
        const radiusAt = (y: number) => {
          if (y <= profile[0][0]) return profile[0][1];
          for (let i = 1; i < profile.length; i++) {
            if (y <= profile[i][0]) {
              const [y0, r0] = profile[i - 1];
              const [y1, r1] = profile[i];
              const t = (y - y0) / (y1 - y0);
              const sm = t * t * (3 - 2 * t);
              return r0 + (r1 - r0) * sm;
            }
          }
          return profile[profile.length - 1][1];
        };
        const tmpC = new THREE.Color();
        const colorAt = (y: number) => {
          const blend = 0.035;
          const gIn = THREE.MathUtils.smoothstep(y, 0.44 - blend, 0.44 + blend);
          const gOut = 1 - THREE.MathUtils.smoothstep(y, 0.78 - blend, 0.78 + blend);
          tmpC.copy(cShell).lerp(cPlate, Math.min(gIn, gOut));
          for (const gy of [0.555, 0.655]) {
            const d = Math.abs(y - gy);
            if (d < 0.012) tmpC.lerp(cDark, 1 - d / 0.012);
          }
          return tmpC;
        };
        const rings = 64;
        const segs = 72;
        const yMin = 0.08;
        const yMax = 1.48;
        const positions: number[] = [];
        const cols: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= rings; i++) {
          const y = yMin + ((yMax - yMin) * i) / rings;
          let r = radiusAt(y);
          if (y > 0.44 && y < 0.78) r *= 1 + 0.012 * Math.sin(((y - 0.44) / 0.34) * Math.PI * 3);
          const col = colorAt(y);
          const pecG = Math.exp(-Math.pow((y - 1.13) / 0.17, 2));
          for (let j = 0; j <= segs; j++) {
            const th = (j / segs) * Math.PI * 2;
            const x = r * sx * Math.cos(th);
            let z = r * sz * Math.sin(th);
            const front = Math.max(0, Math.sin(th));
            z += 0.065 * bulk * pecG * Math.pow(front, 1.2) * (0.25 + 0.75 * Math.abs(Math.sin(2 * th)));
            z -= 0.014 * pecG * Math.exp(-Math.pow((th - Math.PI / 2) / 0.2, 2));
            positions.push(x, y, z);
            cols.push(col.r, col.g, col.b);
            uvs.push((j / segs) * 3, y * 1.4);
          }
        }
        for (let i = 0; i < rings; i++) {
          for (let j = 0; j < segs; j++) {
            const a = i * (segs + 1) + j;
            const b = a + 1;
            const c = a + segs + 1;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }
        // Bottom cap
        const botIdx = positions.length / 3;
        positions.push(0, 0.04, 0);
        cols.push(cShell.r, cShell.g, cShell.b);
        uvs.push(0.5, 0);
        for (let j = 0; j < segs; j++) indices.push(botIdx, j, j + 1);
        // Top cap
        const topIdx = positions.length / 3;
        positions.push(0, 1.5, 0);
        cols.push(cShell.r, cShell.g, cShell.b);
        uvs.push(0.5, 2);
        const topStart = rings * (segs + 1);
        for (let j = 0; j < segs; j++) indices.push(topIdx, topStart + j + 1, topStart + j);

        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      };
      add(buildTorso(), bodyMat, [0, 0, 0]);

      // Belt band hugging the waist + buckle
      const belt = add(new THREE.CylinderGeometry(0.262, 0.259, 0.08, 48, 1, true), darkDS, [0, 0.36, 0]);
      belt.scale.set(sx, 1, sz);
      add(new RoundedBoxGeometry(0.1, 0.05, 0.03, 2, 0.01), plateMat, [0, 0.36, 0.215 * bulk]);
      // Codpiece — flattened, subtle
      ball(group, 0.14, shellMat, [0, 0.15, 0.15 * bulk], [0.9 * bulk, 0.5, 0.4]);
      // Backpack + tanks + nozzles
      add(new RoundedBoxGeometry(0.36, 0.54, 0.14, 3, 0.04), darkMat, [0, 0.94, -0.3 * bulk]);
      for (let i = 0; i < 3; i++) {
        add(new RoundedBoxGeometry(0.24, 0.045, 0.02, 2, 0.008), plateMat, [0, 1.08 - i * 0.13, -0.372 * bulk]);
      }
      for (const side of [-1, 1]) {
        add(new THREE.CapsuleGeometry(0.045, 0.3, 8, 16), plateMat, [side * 0.115, 0.94, -0.385 * bulk]);
        add(new THREE.CylinderGeometry(0.032, 0.038, 0.09, 16), darkMat, [side * 0.115, 1.24, -0.36 * bulk], [0.3, 0, 0]);
      }

      // Arc reactor — circular ring + glowing core on the chest
      if (s.reactor) {
        add(new THREE.TorusGeometry(0.1, 0.017, 12, 48), plateMat, [0, 0.9, 0.262 * bulk]);
        const core = add(new THREE.CircleGeometry(0.086, 48), reactorMat, [0, 0.9, 0.266 * bulk]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.12, 48), glowMat, [0, 0.9, 0.258 * bulk]);
        glowDisc.castShadow = false;
        const reactorLight = new THREE.PointLight(energyC, 1.6, 1.4);
        reactorLight.position.set(0, 0.9, 0.55 * bulk);
        group.add(reactorLight);
      }

      // ---- NECK + GORGET ----
      add(new THREE.CylinderGeometry(0.1, 0.115, 0.18, 24), darkMat, [0, 1.49, 0]);
      const gorgetProfile: [number, number][] = [[0.185, -0.035], [0.19, 0.0], [0.175, 0.03], [0.135, 0.055]];
      const gorgetPts = gorgetProfile.map(([r, y]) => new THREE.Vector2(r, y));
      const gorget = add(new THREE.LatheGeometry(gorgetPts, 48), shellDS, [0, 1.44, 0]);
      gorget.scale.set(1.15 * bulk, 1, 0.85 * bulk);

      // ---- HELMET: deformed sphere cranium + matching gold faceplate patch ----
      const deformHead = (geo: THREE.BufferGeometry, R: number) => {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i);
          const y = pos.getY(i);
          let z = pos.getZ(i);
          const ny = y / R;
          if (ny < 0) {
            const f = 1 + ny * 0.2;
            x *= f;
            z *= f;
          }
          if (z < 0) z *= 0.92;
          pos.setXYZ(i, x, y, z);
        }
        geo.computeVertexNormals();
      };
      const headG = new THREE.Group();
      headG.position.set(0, 1.56, 0);
      headG.rotation.x = 0.08;
      group.add(headG);
      // Single sculpted helmet mesh — gold faceplate painted into the vertices
      const helmetGeo = new THREE.SphereGeometry(0.225, 64, 48);
      deformHead(helmetGeo, 0.225);
      {
        const pos = helmetGeo.attributes.position;
        const cols = new Float32Array(pos.count * 3);
        const tmp = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          const az = Math.atan2(z, x);
          const pol = Math.acos(THREE.MathUtils.clamp(y / 0.225, -1, 1));
          const dAz = Math.abs(az - Math.PI / 2);
          const inFace = dAz < 0.92 && pol > 0.95 && pol < 2.45;
          const edge = Math.min((0.92 - dAz) / 0.12, (pol - 0.95) / 0.12, (2.45 - pol) / 0.12);
          const t = THREE.MathUtils.clamp(edge, 0, 1);
          tmp.copy(cShell).lerp(cPlate, t);
          cols[i * 3] = tmp.r;
          cols[i * 3 + 1] = tmp.g;
          cols[i * 3 + 2] = tmp.b;
        }
        helmetGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      }
      const helmet = addTo(headG, helmetGeo, bodyMat, [0, 0.16, 0]);
      helmet.scale.set(0.88, 1.05, 0.95);
      // Eyes: angled glowing slits sitting proud of the faceplate surface
      for (const side of [-1, 1]) {
        const eye = addTo(headG, new THREE.PlaneGeometry(0.085, 0.028), reactorMat, [side * 0.09, 0.215, 0.2], [-0.15, side * 0.5, side * 0.35]);
        eye.castShadow = false;
        // Ear discs
        addTo(headG, new THREE.CylinderGeometry(0.055, 0.055, 0.035, 24), plateMat, [side * 0.2, 0.14, 0], [0, 0, Math.PI / 2]);
        // Jaw vents
        addTo(headG, new THREE.BoxGeometry(0.02, 0.06, 0.045), edgeMat, [side * 0.13, 0.04, 0.12], [0, side * 0.7, 0]);
      }
      // Nose ridge + mouth slit
      addTo(headG, new THREE.BoxGeometry(0.028, 0.13, 0.02), plateMat, [0, 0.15, 0.222], [0.18, 0, 0]);
      addTo(headG, new THREE.BoxGeometry(0.1, 0.016, 0.015), edgeMat, [0, 0.04, 0.185], [-0.45, 0, 0]);
      // Dragon Slayer: horns + centre fin
      if (dragon) {
        for (const side of [-1, 1]) {
          addTo(headG, new THREE.ConeGeometry(0.04, 0.24, 16), plateMat, [side * 0.145, 0.38, -0.03], [-0.3, 0, side * -0.5]);
        }
        addTo(headG, new THREE.BoxGeometry(0.018, 0.13, 0.27), plateMat, [0, 0.4, -0.05], [0.3, 0, 0]);
      }

      // Muscle-profile limb tubes (lathe) with painted vertex colours
      const limbTube = (profile: [number, number][], color: THREE.Color, radiusScale: number) => {
        const pts = profile.map(([r, y]) => new THREE.Vector2(r * radiusScale, y));
        const geo = new THREE.LatheGeometry(pts, 40);
        const count = geo.attributes.position.count;
        const cols = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          cols[i * 3] = color.r;
          cols[i * 3 + 1] = color.g;
          cols[i * 3 + 2] = color.b;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        return geo;
      };
      const upperArmProfile: [number, number][] = [[0.072, -0.42], [0.082, -0.34], [0.098, -0.22], [0.112, -0.1], [0.108, -0.02], [0.09, 0.03]];
      const forearmProfile: [number, number][] = [[0.068, -0.4], [0.082, -0.3], [0.102, -0.18], [0.112, -0.08], [0.1, -0.01], [0.088, 0.02]];
      const thighProfile: [number, number][] = [[0.105, -0.56], [0.122, -0.44], [0.145, -0.28], [0.155, -0.14], [0.14, -0.02], [0.12, 0.03]];
      const shinProfile: [number, number][] = [[0.078, -0.52], [0.094, -0.4], [0.108, -0.24], [0.114, -0.1], [0.102, -0.01], [0.09, 0.02]];

      // ---- ARMS (shoulder pivot groups, slight outward tilt + elbow bend) ----
      for (const side of [-1, 1]) {
        const armG = new THREE.Group();
        armG.position.set(side * 0.46 * bulk, 1.18, 0);
        armG.rotation.z = side * 0.1;
        group.add(armG);

        // Pauldron — lathe-turned layered plates over the shoulder
        const pauldronProfile: [number, number][] = [[0.02, 0.16], [0.1, 0.145], [0.16, 0.1], [0.2, 0.03], [0.205, -0.01], [0.19, -0.03], [0.15, -0.02], [0.1, 0.02], [0.02, 0.04]];
        const pauldronPts = pauldronProfile.map(([r, y]) => new THREE.Vector2(r * bulk, y));
        const cap1 = addTo(armG, new THREE.LatheGeometry(pauldronPts, 48), shellDS, [side * 0.05, 0.02, 0], [0, 0, side * -0.18]);
        cap1.scale.set(1.2, 1, 1.1);
        const pauldron2Profile: [number, number][] = [[0.02, 0.1], [0.09, 0.09], [0.14, 0.055], [0.17, 0.01], [0.165, -0.015], [0.13, -0.01], [0.08, 0.015], [0.02, 0.03]];
        const pauldron2Pts = pauldron2Profile.map(([r, y]) => new THREE.Vector2(r * bulk, y));
        const cap2 = addTo(armG, new THREE.LatheGeometry(pauldron2Pts, 48), shellDS, [side * 0.055, -0.08, 0], [0, 0, side * -0.18]);
        cap2.scale.set(1.18, 1, 1.08);
        // Shoulder joint
        ball(armG, 0.11 * bulk, darkMat, [0, 0, 0]);
        // Upper arm: sculpted red tube
        addTo(armG, limbTube(upperArmProfile, cShell, limbR), bodyMat, [side * 0.02, 0, 0]);

        // Elbow pivot, forearm bent slightly forward
        const elbowG = new THREE.Group();
        elbowG.position.set(side * 0.03, -0.48, 0);
        elbowG.rotation.x = -0.16;
        armG.add(elbowG);
        ball(elbowG, 0.08 * limbR, darkMat, [0, 0, 0]);
        // Forearm: sculpted gold gauntlet tube + dark wrist cuff
        addTo(elbowG, limbTube(forearmProfile, cPlate, limbR), bodyMat, [0, 0, 0]);
        const cuff = addTo(elbowG, new THREE.TorusGeometry(0.072 * limbR, 0.016, 10, 32), darkMat, [0, -0.38, 0], [Math.PI / 2, 0, 0]);
        cuff.scale.set(1, 1, 1);
        // Fist: rounded gauntlet block + thumb + palm repulsor
        const fist = addTo(elbowG, new RoundedBoxGeometry(0.19 * limbR, 0.18 * limbR, 0.22 * limbR, 4, 0.06), shellMat, [0, -0.52, 0.01], [-0.1, 0, 0]);
        fist.scale.set(1, 1, 1);
        addTo(elbowG, new RoundedBoxGeometry(0.06 * limbR, 0.1 * limbR, 0.07 * limbR, 3, 0.025), shellMat, [-side * 0.085, -0.5, 0.05], [0, 0, side * 0.4]);
        if (s.thrusters) {
          const palm = addTo(elbowG, new THREE.CircleGeometry(0.04, 24), reactorMat, [0, -0.52, 0.115 * limbR], [-0.2, 0, 0]);
          palm.castShadow = false;
        }

        // War Machine: shoulder weapon pod with barrels
        if (war) {
          addTo(armG, new RoundedBoxGeometry(0.15, 0.11, 0.34, 2, 0.03), darkMat, [side * 0.03, 0.17, -0.03]);
          for (let i = 0; i < 3; i++) {
            addTo(armG, new THREE.CylinderGeometry(0.017, 0.017, 0.09, 10), edgeMat, [side * 0.03 + (i - 1) * 0.045, 0.17, 0.16], [Math.PI / 2, 0, 0]);
          }
        }
      }

      // ---- LEGS ----
      for (const side of [-1, 1]) {
        const legX = 0.16 * bulk;
        // Hip joint + sculpted thigh tube
        ball(group, 0.115 * limbR, darkMat, [side * legX, 0.18, 0]);
        addTo(group, limbTube(thighProfile, cShell, limbR), bodyMat, [side * legX, 0.16, 0]);
        // Knee + plate
        ball(group, 0.085 * limbR, darkMat, [side * legX, -0.44, 0.01]);
        ball(group, 0.075 * limbR, shellMat, [side * legX, -0.44, 0.05], [1.05, 0.85, 0.4]);
        // Shin: sculpted gold tube
        addTo(group, limbTube(shinProfile, cPlate, limbR), bodyMat, [side * legX, -0.5, 0]);
        // Ankle + rounded boot + toe + sole
        ball(group, 0.065 * limbR, darkMat, [side * legX, -1.04, 0]);
        add(new RoundedBoxGeometry(0.17 * limbR, 0.11, 0.29, 3, 0.045), shellMat, [side * legX, -1.13, 0.04]);
        ball(group, 0.07 * limbR, shellMat, [side * legX, -1.14, 0.15], [1, 0.55, 1.15]);
        add(new RoundedBoxGeometry(0.16 * limbR, 0.035, 0.3, 2, 0.015), darkMat, [side * legX, -1.19, 0.04]);
        // Boot thruster at the heel
        if (s.thrusters) {
          add(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 20), darkMat, [side * legX, -1.13, -0.1], [Math.PI / 2, 0, 0]);
          const bring = add(new THREE.RingGeometry(0.028, 0.05, 20), reactorMat, [side * legX, -1.13, -0.155], [0, Math.PI, 0]);
          bring.castShadow = false;
        }
      }

      group.position.y = 0.05;
    },
    [colors]
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07111b");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, element.clientWidth / Math.max(1, element.clientHeight), 0.1, 100);
    camera.position.set(1.2, 0.4, 5);
    camera.lookAt(0, 0.1, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const key = new THREE.DirectionalLight(0xffe2b0, 2.6);
    key.position.set(4, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x65dfff, 1.6);
    fill.position.set(-5, 1, 3);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x2869c5, 2.6);
    rim.position.set(-3, 4, -5);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);
    groupRef.current = group;

    const stage = new THREE.Group();
    scene.add(stage);
    stageRef.current = stage;

    buildArmor(state);
    fitCamera();

    let down = false;
    let lastX = 0;
    let lastY = 0;
    let lastInteract = performance.now();
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown") {
        down = true;
        lastX = event.clientX;
        lastY = event.clientY;
        renderer.domElement.setPointerCapture(event.pointerId);
      } else if (event.type === "pointermove" && down) {
        rotRef.current.ty += (event.clientX - lastX) * 0.008;
        rotRef.current.tx += (event.clientY - lastY) * 0.005;
        rotRef.current.tx = THREE.MathUtils.clamp(rotRef.current.tx, -0.6, 0.6);
        lastX = event.clientX;
        lastY = event.clientY;
        lastInteract = performance.now();
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);

    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      const r = rotRef.current;
      if (!down && performance.now() - lastInteract > 3000) r.ty += 0.0035;
      r.y += (r.ty - r.y) * 0.12;
      r.x += (r.tx - r.x) * 0.12;
      if (groupRef.current) {
        groupRef.current.rotation.y = r.y;
        groupRef.current.rotation.x = r.x;
      }
      renderer.render(scene, camera);
    };
    animate();

    const resize = () => {
      if (!element.clientWidth || !cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = element.clientWidth / Math.max(1, element.clientHeight);
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(element.clientWidth, element.clientHeight);
      fitCamera();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    return () => {
      cancelAnimationFrame(frameRef.current);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", pointer);
      renderer.domElement.removeEventListener("pointermove", pointer);
      renderer.domElement.removeEventListener("pointerup", pointer);
      renderer.dispose();
      scene.environment?.dispose();
      element.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      groupRef.current = null;
      stageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    buildArmor(state);
    fitCamera();
  }, [state, buildArmor, fitCamera]);

  const applyPreset = (preset: ArmorPreset) => {
    setState({ ...state, preset, shell: preset.shell, plate: preset.plate, dark: preset.dark, energy: preset.energy });
  };

  const randomize = () => {
    setGenerating(true);
    const preset = PRESETS[Math.floor(Math.random() * PRESETS.length)];
    const jitter = (c: string) => {
      const color = new THREE.Color(c);
      color.offsetHSL((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08);
      return `#${color.getHexString()}`;
    };
    setTimeout(() => {
      setState({
        preset,
        shell: jitter(preset.shell),
        plate: jitter(preset.plate),
        dark: jitter(preset.dark),
        energy: jitter(preset.energy),
        reactor: Math.random() > 0.1,
        thrusters: Math.random() > 0.1,
        bulkJitter: 0.9 + Math.random() * 0.25,
      });
      setGenerating(false);
    }, 250);
  };

  const exportGLB = async () => {
    setExporting(true);
    try {
      const exportScene = new THREE.Scene();
      const exportGroup = new THREE.Group();
      const exportStage = new THREE.Group();
      exportScene.add(exportGroup);
      exportScene.add(exportStage);

      const savedScene = sceneRef.current;
      const savedGroup = groupRef.current;
      const savedStage = stageRef.current;
      sceneRef.current = exportScene;
      groupRef.current = exportGroup;
      stageRef.current = exportStage;

      buildArmor(state);

      sceneRef.current = savedScene;
      groupRef.current = savedGroup;
      stageRef.current = savedStage;

      const exporter = new GLTFExporter();
      const gltf = await exporter.parseAsync(exportScene);
      const blob = new Blob([JSON.stringify(gltf)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${state.preset.id.toLowerCase()}-armor.glb`;
      link.click();
      URL.revokeObjectURL(url);
      setExported(true);
      setTimeout(() => setExported(false), 1500);
    } catch {
      // export failed
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="armor-modeler">
      <div className="armor-viewport">
        <div ref={host} className="armor-host" />
        <div className="armor-mark">{state.preset.name}</div>
        <div className="armor-drag">DRAG TO ROTATE</div>
        <div className="armor-toolbar">
          <button className="toolbar-btn" onClick={randomize} disabled={generating} title="Generate new armor variant">
            {generating ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
            <span>GENERATE</span>
          </button>
          <button className="toolbar-btn" onClick={exportGLB} disabled={exporting} title="Export GLB model">
            {exporting ? <Save size={14} className="spin" /> : <Download size={14} />}
            <span>EXPORT GLB</span>
          </button>
          {exported && <span className="exported">EXPORTED</span>}
        </div>
      </div>

      <div className="armor-controls">
        <div className="control-group">
          <div className="control-label">ARMOUR PRESET</div>
          <div className="preset-list">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className={`preset-btn ${state.preset.id === p.id ? "active" : ""}`}
                onClick={() => applyPreset(p)}
              >
                <div className="preset-swatch" style={{ background: p.shell }} />
                <div className="preset-swatch" style={{ background: p.plate }} />
                <div className="preset-info">
                  <div className="preset-name">{p.name}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="control-label">LIVERY <span>MATERIAL FINISH</span></div>
          <div className="color-row">
            <label>SHELL <input type="color" value={state.shell} onChange={(e) => setState({ ...state, shell: e.target.value })} /></label>
            <label>PLATE <input type="color" value={state.plate} onChange={(e) => setState({ ...state, plate: e.target.value })} /></label>
            <label>FRAME <input type="color" value={state.dark} onChange={(e) => setState({ ...state, dark: e.target.value })} /></label>
            <label>ENERGY <input type="color" value={state.energy} onChange={(e) => setState({ ...state, energy: e.target.value })} /></label>
          </div>
        </div>

        <div className="control-group">
          <div className="control-label">SYSTEMS <span>TOGGLES</span></div>
          <div className="toggle-row">
            <label className="toggle">
              <input
                type="checkbox"
                checked={state.reactor}
                onChange={(e) => setState({ ...state, reactor: e.target.checked })}
              />
              ARC REACTOR
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={state.thrusters}
                onChange={(e) => setState({ ...state, thrusters: e.target.checked })}
              />
              THRUSTERS
            </label>
          </div>
        </div>

        <div className="control-footer">
          <button className="save-build" onClick={randomize} disabled={generating}>
            {generating ? "GENERATING…" : "GENERATE NEW ARMOR"}
          </button>
          <button className="save-build secondary" onClick={() => applyPreset(PRESETS[0])}>
            RESET TO MK-III
          </button>
        </div>
      </div>
    </div>
  );
}
