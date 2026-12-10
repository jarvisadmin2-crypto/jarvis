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

// Procedural panel-line / rivet / scratch textures so surfaces read as painted metal
function makePanelTextures() {
  const S = 1024;
  const rc = document.createElement("canvas");
  rc.width = rc.height = S;
  const bc = document.createElement("canvas");
  bc.width = bc.height = S;
  const r = rc.getContext("2d")!;
  const b = bc.getContext("2d")!;
  r.fillStyle = "#9a9a9a";
  r.fillRect(0, 0, S, S);
  b.fillStyle = "#808080";
  b.fillRect(0, 0, S, S);
  // Panel rectangles with rivets
  for (let i = 0; i < 34; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const w = 70 + Math.random() * 220;
    const h = 50 + Math.random() * 170;
    r.strokeStyle = "rgba(235,235,235,0.7)";
    r.lineWidth = 4;
    r.strokeRect(x, y, w, h);
    b.strokeStyle = "rgba(15,15,15,0.95)";
    b.lineWidth = 4;
    b.strokeRect(x, y, w, h);
    r.fillStyle = "rgba(215,215,215,0.8)";
    b.fillStyle = "rgba(25,25,25,0.85)";
    for (let rx = x + 12; rx < x + w - 6; rx += 22) {
      r.beginPath();
      r.arc(rx, y + 7, 2.2, 0, 7);
      r.fill();
      b.beginPath();
      b.arc(rx, y + 7, 2.2, 0, 7);
      b.fill();
    }
    for (let ry = y + 12; ry < y + h - 6; ry += 22) {
      r.beginPath();
      r.arc(x + 7, ry, 2.2, 0, 7);
      r.fill();
      b.beginPath();
      b.arc(x + 7, ry, 2.2, 0, 7);
      b.fill();
    }
  }
  // Scratches
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const a = Math.random() * Math.PI;
    const l = 10 + Math.random() * 70;
    r.strokeStyle = `rgba(185,185,185,${0.12 + Math.random() * 0.3})`;
    r.lineWidth = 1.2;
    r.beginPath();
    r.moveTo(x, y);
    r.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    r.stroke();
    b.strokeStyle = "rgba(55,55,55,0.4)";
    b.lineWidth = 1.2;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    b.stroke();
  }
  // Smudge blotches
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const rad = 40 + Math.random() * 110;
    const g = r.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(155,155,155,0.10)");
    g.addColorStop(1, "rgba(155,155,155,0)");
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
  const pulseRef = useRef<{ light?: THREE.PointLight; glow?: THREE.MeshBasicMaterial }>({});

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
    const dist = Math.max(fitH, fitW) * 1.18;
    const dir = new THREE.Vector3(0.3, 0.14, 1).normalize();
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
      pulseRef.current = {};

      const [shellC, plateC, darkC, energyC] = colors;
      const { roughTex, bumpTex } = makePanelTextures();

      // ---- Materials: painted metal with clearcoat, worn via procedural maps ----
      const bodyMat = new THREE.MeshPhysicalMaterial({
        vertexColors: true, metalness: 0.55, roughness: 1.0,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.55,
        clearcoat: 0.18, clearcoatRoughness: 0.5, envMapIntensity: 0.7,
      });
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: shellC, metalness: 0.6, roughness: 1.0,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.55,
        clearcoat: 0.18, clearcoatRoughness: 0.5, envMapIntensity: 0.7,
      });
      const shellDS = shellMat.clone();
      shellDS.side = THREE.DoubleSide;
      const plateMat = new THREE.MeshPhysicalMaterial({
        color: plateC, metalness: 1.0, roughness: 0.6,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.5,
        clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 1.0,
      });
      const plateDS = plateMat.clone();
      plateDS.side = THREE.DoubleSide;
      const darkMat = new THREE.MeshStandardMaterial({
        color: darkC, metalness: 0.85, roughness: 1.0,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.35, envMapIntensity: 0.8,
      });
      const darkDS = darkMat.clone();
      darkDS.side = THREE.DoubleSide;
      const edgeMat = new THREE.MeshStandardMaterial({ color: "#0b0c0f", metalness: 0.8, roughness: 0.5 });
      const reactorMat = new THREE.MeshBasicMaterial({ color: energyC });
      const glowMat = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.16, side: THREE.DoubleSide });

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
      const rbox = (parent: THREE.Object3D, w: number, h: number, d: number, r: number, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) =>
        addTo(parent, new RoundedBoxGeometry(w, h, d, 4, r), material, position, rotation);

      const id = s.preset.id;
      const hulk = id === "HULKBUSTER";
      const war = id === "WAR-MACHINE";
      const dragon = id === "DRAGON";
      const bulk = (hulk ? 1.3 : war ? 1.12 : 1) * s.bulkJitter;
      const limbBulk = (hulk ? 1.45 : war ? 1.18 : 1) * s.bulkJitter;

      // ---- Stage: raised display platform + glowing ring + floor ----
      const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.78, 0.05, 72),
        new THREE.MeshStandardMaterial({ color: "#0d1622", metalness: 0.3, roughness: 0.6 })
      );
      platform.position.set(0, -0.025, 0);
      platform.receiveShadow = true;
      stage.add(platform);
      const stageRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.011, 10, 128),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.75 })
      );
      stageRing.position.set(0, 0.004, 0);
      stageRing.rotation.x = Math.PI / 2;
      stage.add(stageRing);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.8, 64),
        new THREE.MeshStandardMaterial({ color: "#060b12", roughness: 0.95, metalness: 0 })
      );
      floor.position.set(0, -0.052, 0);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      stage.add(floor);

      // ---- TORSO: lofted shell, sculpted pecs/abs, painted vertex-colour zones ----
      const buildTorso = () => {
        // [y, rx, rz, cz] bottom -> top
        const rings: [number, number, number, number][] = [
          [1.3, 0.255, 0.17, 0],
          [1.42, 0.3, 0.2, 0.005],
          [1.54, 0.31, 0.205, 0.005],
          [1.64, 0.275, 0.185, 0],
          [1.74, 0.285, 0.19, 0.005],
          [1.86, 0.31, 0.21, 0.01],
          [1.98, 0.345, 0.23, 0.01],
          [2.1, 0.395, 0.255, 0.015],
          [2.22, 0.43, 0.27, 0.015],
          [2.34, 0.425, 0.26, 0.01],
          [2.44, 0.365, 0.225, 0.005],
          [2.52, 0.24, 0.17, 0],
          [2.56, 0.13, 0.115, 0],
        ];
        const segs = 96;
        const yMin = rings[0][0];
        const yMax = rings[rings.length - 1][0];
        const rows = 96;
        const positions: number[] = [];
        const cols: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        const tmpC = new THREE.Color();
        const gauss = (v: number, c: number, w: number) => Math.exp(-((v - c) * (v - c)) / (w * w));

        const radiusAt = (y: number) => {
          for (let i = 1; i < rings.length; i++) {
            if (y <= rings[i][0]) {
              const [y0, rx0, rz0, cz0] = rings[i - 1];
              const [y1, rx1, rz1, cz1] = rings[i];
              const t = (y - y0) / (y1 - y0);
              const sm = t * t * (3 - 2 * t);
              return { rx: rx0 + (rx1 - rx0) * sm, rz: rz0 + (rz1 - rz0) * sm, cz: cz0 + (cz1 - cz0) * sm };
            }
          }
          const last = rings[rings.length - 1];
          return { rx: last[1], rz: last[2], cz: last[3] };
        };

        for (let i = 0; i <= rows; i++) {
          const y = yMin + ((yMax - yMin) * i) / rows;
          const { rx, rz, cz } = radiusAt(y);
          for (let j = 0; j <= segs; j++) {
            const th = (j / segs) * Math.PI * 2;
            const cosT = Math.cos(th);
            const sinT = Math.sin(th);
            let x = rx * bulk * cosT;
            let z = cz * bulk + rz * bulk * sinT;
            const front = Math.max(0, sinT);
            // Sculpted pecs with carved under-pec shadow line
            if (front > 0.05 && y > 1.95 && y < 2.48) {
              for (const pcx of [-0.17, 0.17]) {
                const g = gauss(x, pcx * bulk, 0.16 * bulk) * gauss(y, 2.26, 0.14);
                z += 0.075 * bulk * g * Math.pow(front, 1.3);
                const under = gauss(x, pcx * bulk, 0.15 * bulk) * gauss(y, 2.11, 0.04);
                z -= 0.028 * under * Math.pow(front, 1.3);
              }
              // Centre chest groove
              const groove = Math.max(0, 1 - Math.abs(x) / (0.035 * bulk));
              const yFade = THREE.MathUtils.smoothstep(y, 2.02, 2.1) * (1 - THREE.MathUtils.smoothstep(y, 2.36, 2.44));
              z -= 0.02 * groove * yFade * front;
            }
            // Segmented abs: deep grooves between raised blocks + centre line
            if (front > 0.05 && y > 1.64 && y < 2.04) {
              for (const gy of [1.78, 1.9]) {
                z -= 0.034 * gauss(y, gy, 0.028) * front;
              }
              for (const by of [1.72, 1.84, 1.97]) {
                z += 0.016 * gauss(y, by, 0.045) * front;
              }
              const centre = Math.max(0, 1 - Math.abs(x) / (0.03 * bulk));
              z -= 0.02 * centre * front;
            }
            positions.push(x, y, z);
            // Paint zones: red chest/hips, gold abs, dark waist band + grooves
            tmpC.copy(cShell);
            const absIn = THREE.MathUtils.smoothstep(y, 1.66, 1.72) * (1 - THREE.MathUtils.smoothstep(y, 1.98, 2.04));
            tmpC.lerp(cPlate, absIn);
            const waist = THREE.MathUtils.smoothstep(y, 1.58, 1.62) * (1 - THREE.MathUtils.smoothstep(y, 1.66, 1.7));
            tmpC.lerp(cDark, waist * 0.85);
            if (front > 0.3) {
              for (const gy of [1.78, 1.9]) tmpC.lerp(cDark, 0.9 * gauss(y, gy, 0.024) * absIn);
              const centre = Math.max(0, 1 - Math.abs(x) / (0.03 * bulk));
              tmpC.lerp(cDark, 0.65 * centre * absIn);
            }
            cols.push(tmpC.r, tmpC.g, tmpC.b);
            uvs.push((j / segs) * 3, ((y - yMin) / (yMax - yMin)) * 2);
          }
        }
        for (let i = 0; i < rows; i++) {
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
        positions.push(0, yMin - 0.04, 0);
        cols.push(cShell.r, cShell.g, cShell.b);
        uvs.push(0.5, 0);
        for (let j = 0; j < segs; j++) indices.push(botIdx, j, j + 1);
        // Top cap
        const topIdx = positions.length / 3;
        positions.push(0, yMax + 0.02, 0);
        cols.push(cShell.r, cShell.g, cShell.b);
        uvs.push(0.5, 2);
        const topStart = rows * (segs + 1);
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

      // Belt + buckle
      const belt = add(new THREE.TorusGeometry(0.295, 0.034, 14, 72), darkMat, [0, 1.66, 0], [Math.PI / 2, 0, 0]);
      belt.scale.set(bulk, 0.72 * bulk, 1);
      rbox(group, 0.11, 0.055, 0.03, 0.012, plateMat, [0, 1.66, 0.245 * bulk]);
      // Codpiece — subtle flattened plate
      ball(group, 0.16, shellMat, [0, 1.4, 0.13 * bulk], [0.95 * bulk, 0.62, 0.45]);

      // ---- Backpack: housing, thruster pods, tanks, vents ----
      const pack = new THREE.Group();
      pack.position.set(0, 2.08, -0.27 * bulk);
      group.add(pack);
      rbox(pack, 0.42 * bulk, 0.54, 0.16, 0.05, darkMat, [0, 0, 0]);
      rbox(pack, 0.3 * bulk, 0.4, 0.03, 0.012, plateMat, [0, 0.02, -0.085]);
      for (let i = 0; i < 3; i++) {
        rbox(pack, 0.2 * bulk, 0.028, 0.015, 0.006, edgeMat, [0, 0.12 - i * 0.11, -0.1]);
      }
      for (const side of [-1, 1]) {
        addTo(pack, new THREE.CapsuleGeometry(0.05, 0.34, 8, 20), plateMat, [side * 0.24 * bulk, 0.02, -0.02]);
        const pod = addTo(pack, new THREE.CylinderGeometry(0.058, 0.066, 0.2, 24), darkMat, [side * 0.12 * bulk, 0.34, -0.03], [0.45, 0, 0]);
        pod.castShadow = true;
        addTo(pack, new THREE.CylinderGeometry(0.066, 0.04, 0.09, 24), edgeMat, [side * 0.12 * bulk, 0.42, -0.075], [0.45, 0, 0]);
        if (s.thrusters) {
          const glow = addTo(pack, new THREE.CircleGeometry(0.032, 24), reactorMat, [side * 0.12 * bulk, 0.445, -0.105], [0.45 - Math.PI / 2 + Math.PI, 0, 0]);
          glow.castShadow = false;
        }
      }

      // ---- Arc reactor: recessed housing proud of the chest surface ----
      if (s.reactor) {
        const rz = 0.3 * bulk;
        add(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 48), darkMat, [0, 2.12, rz], [Math.PI / 2 - 0.08, 0, 0]);
        add(new THREE.TorusGeometry(0.098, 0.017, 14, 56), plateMat, [0, 2.12, rz + 0.016], [-0.08, 0, 0]);
        const core = add(new THREE.CircleGeometry(0.084, 48), reactorMat, [0, 2.12, rz + 0.018], [-0.08, 0, 0]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.14, 48), glowMat, [0, 2.12, rz + 0.012], [-0.08, 0, 0]);
        glowDisc.castShadow = false;
        pulseRef.current.glow = glowMat;
        const reactorLight = new THREE.PointLight(energyC, 1.8, 2.2);
        reactorLight.position.set(0, 2.12, 0.55 * bulk);
        group.add(reactorLight);
        pulseRef.current.light = reactorLight;
      }

      // ---- Neck + gorget collar ----
      add(new THREE.CylinderGeometry(0.105, 0.12, 0.18, 28), darkMat, [0, 2.55, 0]);
      const gorgetProfile: [number, number][] = [[0.215, -0.05], [0.21, -0.015], [0.175, 0.025], [0.14, 0.05]];
      const gorgetPts = gorgetProfile.map(([r, y]) => new THREE.Vector2(r * bulk, y));
      const gorget = add(new THREE.LatheGeometry(gorgetPts, 56), shellDS, [0, 2.5, 0]);
      gorget.scale.set(1.08, 1, 0.85);

      // ---- HELMET: lathe cranium + gold faceplate, vertex-deformed ----
      const deformHelmet = (geo: THREE.BufferGeometry) => {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i);
          const y = pos.getY(i);
          let z = pos.getZ(i);
          // Jaw taper
          const t = THREE.MathUtils.clamp((-y - 0.02) / 0.18, 0, 1);
          x *= 1 - 0.3 * t * t;
          if (z > 0) z *= 1 - 0.16 * t;
          // Flatten the face plane
          if (z > 0.08) z = 0.08 + (z - 0.08) * 0.88;
          // Brow bulge
          if (z > 0.08) z += 0.014 * Math.exp(-Math.pow((y - 0.1) / 0.055, 2));
          // Chin jut
          if (z > 0.08) z += 0.01 * Math.exp(-Math.pow((y + 0.165) / 0.045, 2));
          pos.setXYZ(i, x, y, z);
        }
        geo.computeVertexNormals();
      };
      const headG = new THREE.Group();
      headG.position.set(0, 2.66, 0.01);
      headG.rotation.x = 0.06;
      headG.scale.setScalar(1.0);
      group.add(headG);

      const craniumProfile: [number, number][] = [
        [0.02, -0.2], [0.1, -0.195], [0.15, -0.16], [0.178, -0.1], [0.192, -0.02],
        [0.195, 0.06], [0.188, 0.13], [0.165, 0.2], [0.125, 0.26], [0.07, 0.3], [0.02, 0.32], [0.001, 0.325],
      ];
      // Flatten the crown so the helmet reads as a helmet, not a bullet
      for (const p of craniumProfile) {
        if (p[1] > 0.2) p[1] = 0.2 + (p[1] - 0.2) * 0.4;
      }
      const craniumGeo = new THREE.LatheGeometry(craniumProfile.map(([r, y]) => new THREE.Vector2(r, y)), 64);
      deformHelmet(craniumGeo);
      const cranium = addTo(headG, craniumGeo, shellMat, [0, 0, 0]);
      cranium.scale.set(1.0, 0.9, 1.04);

      const faceProfile: [number, number][] = [
        [0.11, -0.19], [0.158, -0.155], [0.185, -0.1], [0.198, -0.02], [0.202, 0.06], [0.195, 0.13], [0.185, 0.17], [0.165, 0.2],
      ];
      const faceGeo = new THREE.LatheGeometry(faceProfile.map(([r, y]) => new THREE.Vector2(r, y)), 64, -1.45, 2.9);
      deformHelmet(faceGeo);
      const faceplate = addTo(headG, faceGeo, plateDS, [0, 0, 0]);
      faceplate.scale.set(1.0, 0.9, 1.04);

      // Eyes: dark sockets + angled glowing slits
      for (const side of [-1, 1]) {
        addTo(headG, new THREE.BoxGeometry(0.105, 0.038, 0.012), edgeMat, [side * 0.092, 0.07, 0.178], [-0.18, side * -0.42, side * 0.38]);
        const eye = addTo(headG, new THREE.PlaneGeometry(0.09, 0.026), reactorMat, [side * 0.092, 0.07, 0.185], [-0.18, side * -0.42, side * 0.38]);
        eye.castShadow = false;
        // Ear discs
        addTo(headG, new THREE.CylinderGeometry(0.054, 0.054, 0.032, 28), plateMat, [side * 0.192, 0.0, 0], [0, 0, Math.PI / 2]);
        // Jaw side vents
        addTo(headG, new THREE.BoxGeometry(0.014, 0.055, 0.032), edgeMat, [side * 0.128, -0.085, 0.114], [0, side * -0.6, 0]);
      }
      // Nose ridge, mouth slit, chin vent
      addTo(headG, new THREE.BoxGeometry(0.024, 0.11, 0.018), plateMat, [0, 0.0, 0.186], [0.14, 0, 0]);
      addTo(headG, new THREE.BoxGeometry(0.09, 0.014, 0.012), edgeMat, [0, -0.115, 0.164], [0.35, 0, 0]);
      addTo(headG, new THREE.BoxGeometry(0.05, 0.02, 0.01), edgeMat, [0, -0.162, 0.15], [0.5, 0, 0]);
      // Dragon Slayer: horns + centre fin
      if (dragon) {
        for (const side of [-1, 1]) {
          addTo(headG, new THREE.ConeGeometry(0.04, 0.26, 20), plateMat, [side * 0.135, 0.3, -0.02], [-0.25, 0, side * -0.55]);
        }
        addTo(headG, new THREE.BoxGeometry(0.016, 0.13, 0.28), plateMat, [0, 0.34, -0.04], [0.25, 0, 0]);
      }

      // ---- Limb helpers: lathe profiles (bottom -> top) with muscle bulge deform ----
      const limbLathe = (profile: [number, number][], radiusScale: number, bulge?: { y: number; w: number; amt: number; front: boolean }) => {
        const pts = profile.map(([r, y]) => new THREE.Vector2(r * radiusScale, y));
        const geo = new THREE.LatheGeometry(pts, 48);
        if (bulge) {
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const z = pos.getZ(i);
            const g = Math.exp(-Math.pow((y - bulge.y) / bulge.w, 2));
            if (bulge.front && z > 0) pos.setZ(i, z + bulge.amt * g);
            if (!bulge.front && z < 0) pos.setZ(i, z - bulge.amt * g);
          }
          geo.computeVertexNormals();
        }
        return geo;
      };
      const upperArmProfile: [number, number][] = [[0.09, -0.52], [0.095, -0.47], [0.105, -0.38], [0.118, -0.28], [0.132, -0.18], [0.134, -0.1], [0.115, -0.02], [0.075, 0.04]];
      const forearmProfile: [number, number][] = [[0.092, -0.49], [0.106, -0.45], [0.122, -0.38], [0.13, -0.3], [0.128, -0.22], [0.117, -0.12], [0.1, -0.04], [0.08, 0.03]];
      const thighProfile: [number, number][] = [[0.125, -0.53], [0.142, -0.46], [0.162, -0.36], [0.175, -0.24], [0.172, -0.14], [0.152, -0.04], [0.108, 0.04]];
      const shinProfile: [number, number][] = [[0.082, -0.63], [0.09, -0.58], [0.104, -0.48], [0.118, -0.34], [0.126, -0.2], [0.12, -0.08], [0.103, 0.02]];

      // ---- ARMS ----
      for (const side of [-1, 1]) {
        const armG = new THREE.Group();
        armG.position.set(side * 0.475 * bulk, 2.3, 0);
        armG.rotation.z = side * 0.07;
        group.add(armG);

        // Pauldron: layered spherical caps + gold rim trim (trim parented to the cap so it tracks exactly)
        const pR = 0.165 * bulk;
        const pTheta = Math.PI * 0.55;
        const pauldron = addTo(armG, new THREE.SphereGeometry(pR, 56, 28, 0, Math.PI * 2, 0, pTheta), shellDS, [side * 0.02, 0.04, 0], [0, 0, side * -0.14]);
        pauldron.scale.set(1.12, 0.82, 1.02);
        const rimR = pR * Math.sin(pTheta);
        const rimY = pR * Math.cos(pTheta);
        const trim = addTo(pauldron, new THREE.TorusGeometry(rimR, 0.013, 12, 64), plateMat, [0, rimY, 0], [Math.PI / 2, 0, 0]);
        // Lower lame plate under the main cap
        const lame = addTo(armG, new THREE.SphereGeometry(pR * 0.94, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42), shellDS, [side * 0.02, -0.045, 0], [0, 0, side * -0.14]);
        lame.scale.set(1.12, 0.82, 1.02);
        // Shoulder joint + upper arm
        ball(armG, 0.115 * limbBulk, darkMat, [0, -0.02, 0]);
        addTo(armG, limbLathe(upperArmProfile, limbBulk, { y: -0.16, w: 0.1, amt: 0.02, front: true }), shellMat, [side * 0.015, -0.02, 0]);

        // Elbow + forearm gauntlet
        const elbowG = new THREE.Group();
        elbowG.position.set(side * 0.02, -0.54, 0);
        elbowG.rotation.x = -0.14;
        armG.add(elbowG);
        ball(elbowG, 0.086 * limbBulk, darkMat, [0, 0, 0]);
        addTo(elbowG, limbLathe(forearmProfile, limbBulk, { y: -0.24, w: 0.12, amt: 0.012, front: true }), plateMat, [0, 0, 0]);
        addTo(elbowG, new THREE.TorusGeometry(0.096 * limbBulk, 0.015, 12, 40), darkMat, [0, -0.48, 0], [Math.PI / 2, 0, 0]);

        // Fist: palm block, curled fingers, thumb, knuckle plate, palm repulsor
        const fistG = new THREE.Group();
        fistG.position.set(0, -0.58, 0.005);
        fistG.rotation.x = -0.12;
        elbowG.add(fistG);
        rbox(fistG, 0.185 * limbBulk, 0.18 * limbBulk, 0.2 * limbBulk, 0.05, shellMat, [0, 0, 0]);
        rbox(fistG, 0.17 * limbBulk, 0.1 * limbBulk, 0.09 * limbBulk, 0.035, shellMat, [0, -0.065 * limbBulk, 0.09 * limbBulk], [0.5, 0, 0]);
        rbox(fistG, 0.175 * limbBulk, 0.055 * limbBulk, 0.055 * limbBulk, 0.02, plateMat, [0, -0.03 * limbBulk, 0.11 * limbBulk], [0.35, 0, 0]);
        addTo(fistG, new THREE.CapsuleGeometry(0.038 * limbBulk, 0.08 * limbBulk, 6, 16), shellMat, [-side * 0.092 * limbBulk, -0.02, 0.05], [0.4, 0, side * 0.5]);
        // Finger segment grooves
        for (let fi = 0; fi < 3; fi++) {
          rbox(fistG, 0.012, 0.07 * limbBulk, 0.02, 0.005, edgeMat, [(fi - 1) * 0.045 * limbBulk, -0.07 * limbBulk, 0.125 * limbBulk], [0.5, 0, 0]);
        }
        if (s.thrusters) {
          const palm = addTo(fistG, new THREE.CircleGeometry(0.045, 28), reactorMat, [0, -0.06 * limbBulk, 0.135 * limbBulk], [0.35, 0, 0]);
          palm.castShadow = false;
        }

        // War Machine: shoulder weapon pod with barrels
        if (war) {
          rbox(armG, 0.16, 0.12, 0.36, 0.03, darkMat, [side * 0.03, 0.19, -0.02]);
          for (let i = 0; i < 3; i++) {
            addTo(armG, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 12), edgeMat, [side * 0.03 + (i - 1) * 0.045, 0.19, 0.18], [Math.PI / 2, 0, 0]);
          }
          rbox(armG, 0.05, 0.16, 0.2, 0.015, plateMat, [side * 0.13, 0.12, -0.05]);
        }
      }

      // ---- LEGS ----
      for (const side of [-1, 1]) {
        const legX = 0.17 * bulk;
        ball(group, 0.13 * limbBulk, darkMat, [side * legX, 1.5, 0]);
        addTo(group, limbLathe(thighProfile, limbBulk, { y: -0.2, w: 0.12, amt: 0.022, front: true }), shellMat, [side * legX, 1.52, 0]);
        // Knee joint + plate
        ball(group, 0.098 * limbBulk, darkMat, [side * legX, 0.97, 0.01]);
        ball(group, 0.092 * limbBulk, shellMat, [side * legX, 0.97, 0.06], [1.05, 0.9, 0.45]);
        // Shin with calf bulge
        addTo(group, limbLathe(shinProfile, limbBulk, { y: -0.18, w: 0.11, amt: 0.024, front: false }), plateMat, [side * legX, 0.99, 0]);
        ball(group, 0.078 * limbBulk, darkMat, [side * legX, 0.36, 0]);
        // Boot: shaft + foot + toe + sole + heel thruster
        const bootG = new THREE.Group();
        bootG.position.set(side * legX, 0, 0);
        group.add(bootG);
        rbox(bootG, 0.165 * limbBulk, 0.22, 0.21, 0.05, shellMat, [0, 0.2, 0]);
        rbox(bootG, 0.165 * limbBulk, 0.13, 0.3, 0.045, shellMat, [0, 0.085, 0.045]);
        ball(bootG, 0.082 * limbBulk, shellMat, [0, 0.075, 0.17], [1, 0.62, 1.15]);
        rbox(bootG, 0.175 * limbBulk, 0.04, 0.33, 0.015, darkMat, [0, 0.02, 0.05]);
        // Boot top trim ring
        addTo(bootG, new THREE.TorusGeometry(0.1 * limbBulk, 0.014, 10, 36), plateMat, [0, 0.3, 0], [Math.PI / 2, 0, 0]);
        if (s.thrusters) {
          addTo(bootG, new THREE.CylinderGeometry(0.05, 0.04, 0.11, 24), darkMat, [0, 0.13, -0.13], [Math.PI / 2, 0, 0]);
          const bring = addTo(bootG, new THREE.RingGeometry(0.026, 0.048, 24), reactorMat, [0, 0.13, -0.19], [0, Math.PI, 0]);
          bring.castShadow = false;
        }
      }

      group.position.y = 0;
    },
    [colors]
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07111b");
    scene.fog = new THREE.Fog(0x07111b, 9, 22);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, element.clientWidth / Math.max(1, element.clientHeight), 0.1, 100);
    camera.position.set(1.2, 0.4, 5);
    camera.lookAt(0, 1.4, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room).texture;
    scene.environmentIntensity = 0.35;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.HemisphereLight(0xbdd7ff, 0x1a1208, 0.35));
    const key = new THREE.DirectionalLight(0xffe6c0, 2.1);
    key.position.set(3.5, 5.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.left = -2;
    key.shadow.camera.right = 2;
    key.shadow.camera.top = 3.5;
    key.shadow.camera.bottom = -1;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 15;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.target.position.set(0, 1.4, 0);
    scene.add(key);
    scene.add(key.target);
    const fill = new THREE.DirectionalLight(0x9fd8ff, 0.8);
    fill.position.set(-4, 1.5, 3.5);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x3d7bff, 2.4);
    rim.position.set(-3, 4, -4.5);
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
      const t = performance.now() / 1000;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      if (pulseRef.current.light) pulseRef.current.light.intensity = 1.5 + pulse * 0.9;
      if (pulseRef.current.glow) pulseRef.current.glow.opacity = 0.12 + pulse * 0.1;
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
    setState({ ...state, preset, shell: preset.shell, plate: preset.plate, dark: preset.dark, energy: preset.energy, bulkJitter: 1 });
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
        bulkJitter: 0.92 + Math.random() * 0.2,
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
