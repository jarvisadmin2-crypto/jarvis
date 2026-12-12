import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Play, Download, Save, RefreshCw } from "lucide-react";
import "@/model-source.css";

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
  const [modelUrl, setModelUrl] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [modelError, setModelError] = useState("");
  const [foundModels, setFoundModels] = useState<File[]>([]);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const importedModelRef = useRef<THREE.Group | null>(null);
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

      const bodyMat = new THREE.MeshPhysicalMaterial({
        vertexColors: true, metalness: 0.52, roughness: 0.62,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.08,
        clearcoat: 0.24, clearcoatRoughness: 0.36, envMapIntensity: 0.8,
      });
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: shellC, metalness: 0.58, roughness: 0.56,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.08,
        clearcoat: 0.34, clearcoatRoughness: 0.32, envMapIntensity: 0.85,
      });
      const shellDS = shellMat.clone();
      shellDS.side = THREE.DoubleSide;
      const plateMat = new THREE.MeshPhysicalMaterial({
        color: plateC, metalness: 0.82, roughness: 0.34,
        roughnessMap: roughTex, bumpMap: bumpTex, bumpScale: 0.12,
        clearcoat: 0.58, clearcoatRoughness: 0.2, envMapIntensity: 1.2,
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

      // ========================================================================
      // STAGE
      // ========================================================================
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

      // ========================================================================
      // TORSO — assembled plates, not a smooth barrel
      // ========================================================================
      const torso = new THREE.Group();
      group.add(torso);

      // Upper chest shell — wide, slightly flattened, red
      const chestShell = addTo(torso, new THREE.SphereGeometry(0.31 * bulk, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.7), shellDS, [0, 2.05, 0.14 * bulk]);
      chestShell.scale.set(1.3, 0.82, 0.62);

      // Pec plates — two raised red plates with dark separation
      for (const px of [-0.145, 0.145]) {
        const pec = addTo(torso, new RoundedBoxGeometry(0.185 * bulk, 0.28 * bulk, 0.06, 4, 0.025), shellMat, [px * bulk, 2.22, 0.22 * bulk]);
        pec.scale.set(1.0, 1.0, 0.85);
      }
      // Centre chest groove
      addTo(torso, new RoundedBoxGeometry(0.03 * bulk, 0.32 * bulk, 0.02, 4, 0.01), darkMat, [0, 2.22, 0.24 * bulk]);

      // Segmented abs — gold plates with deep dark grooves between them
      const absY = 1.82;
      for (let i = 0; i < 6; i++) {
        const ax = (i - 2.5) * 0.125 * bulk;
        const aw = 0.115 * bulk;
        const ah = 0.15 * bulk;
        const ab = addTo(torso, new RoundedBoxGeometry(aw, ah, 0.05, 4, 0.02), plateMat, [ax, absY, 0.24 * bulk]);
        ab.scale.set(1.0, 0.88, 1.0);
      }
      // Deep horizontal grooves between abs blocks
      for (const gy of [1.74, 1.9]) {
        addTo(torso, new RoundedBoxGeometry(0.36 * bulk, 0.026, 0.018, 4, 0.01), darkMat, [0, gy, 0.25 * bulk]);
      }
      // Centre ab line
      addTo(torso, new RoundedBoxGeometry(0.022, 0.2, 0.018, 4, 0.01), darkMat, [0, absY, 0.25 * bulk]);

      // Waist band — dark, below abs
      addTo(torso, new THREE.TorusKnotGeometry(0.295 * bulk, 0.034, 64, 16), darkMat, [0, 1.64, 0.23 * bulk], [Math.PI / 2, 0, 0]);
      // Belt buckle
      rbox(torso, 0.115, 0.06, 0.035, 0.012, plateMat, [0, 1.64, 0.265 * bulk]);

      // Codpiece — flattened plate below waist
      const cod = addTo(torso, new RoundedBoxGeometry(0.24 * bulk, 0.15 * bulk, 0.13, 4, 0.03), shellMat, [0, 1.48, 0.17 * bulk]);
      cod.scale.set(1.0, 0.78, 0.92);

      // ========================================================================
      // BACKPACK — proper assembly, not a ring
      // ========================================================================
      const pack = new THREE.Group();
      pack.position.set(0, 2.06, -0.26 * bulk);
      group.add(pack);
      // Main housing
      rbox(pack, 0.44 * bulk, 0.56, 0.18, 0.05, darkMat, [0, 0, 0]);
      // Gold back plate
      rbox(pack, 0.32 * bulk, 0.42, 0.035, 0.012, plateMat, [0, 0.02, -0.095]);
      // Vents
      for (let i = 0; i < 3; i++) {
        rbox(pack, 0.22 * bulk, 0.03, 0.018, 0.006, edgeMat, [0, 0.13 - i * 0.115, -0.11]);
      }
      // Side thrusters
      for (const side of [-1, 1]) {
        addTo(pack, new THREE.CapsuleGeometry(0.055, 0.36, 8, 20), plateMat, [side * 0.26 * bulk, 0.02, -0.02]);
        const pod = addTo(pack, new THREE.CylinderGeometry(0.062, 0.07, 0.22, 24), darkMat, [side * 0.13 * bulk, 0.36, -0.03], [0.45, 0, 0]);
        pod.castShadow = true;
        addTo(pack, new THREE.CylinderGeometry(0.07, 0.042, 0.1, 24), edgeMat, [side * 0.13 * bulk, 0.44, -0.085], [0.45, 0, 0]);
        if (s.thrusters) {
          const glow = addTo(pack, new THREE.CircleGeometry(0.034, 24), reactorMat, [side * 0.13 * bulk, 0.465, -0.115], [0.45 - Math.PI / 2 + Math.PI, 0, 0]);
          glow.castShadow = false;
        }
      }

      // ========================================================================
      // ARC REACTOR
      // ========================================================================
      if (s.reactor) {
        const rz = 0.3 * bulk;
        add(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 48), darkMat, [0, 2.14, rz], [Math.PI / 2 - 0.08, 0, 0]);
        add(new THREE.TorusGeometry(0.102, 0.018, 14, 56), plateMat, [0, 2.14, rz + 0.018], [-0.08, 0, 0]);
        const core = add(new THREE.CircleGeometry(0.088, 48), reactorMat, [0, 2.14, rz + 0.02], [-0.08, 0, 0]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.145, 48), glowMat, [0, 2.14, rz + 0.014], [-0.08, 0, 0]);
        glowDisc.castShadow = false;
        pulseRef.current.glow = glowMat;
        const reactorLight = new THREE.PointLight(energyC, 1.8, 2.2);
        reactorLight.position.set(0, 2.14, 0.55 * bulk);
        group.add(reactorLight);
        pulseRef.current.light = reactorLight;
      }

      // ========================================================================
      // NECK + GORGET
      // ========================================================================
      add(new THREE.CylinderGeometry(0.11, 0.125, 0.19, 28), darkMat, [0, 2.58, 0]);
      const gorgetProfile: [number, number][] = [[0.22, -0.05], [0.215, -0.015], [0.18, 0.025], [0.145, 0.05]];
      const gorgetPts = gorgetProfile.map(([r, y]) => new THREE.Vector2(r * bulk, y));
      const gorget = add(new THREE.LatheGeometry(gorgetPts, 56), shellDS, [0, 2.53, 0]);
      gorget.scale.set(1.1, 1, 0.88);

      // ========================================================================
      // HELMET — wide cranium, large gold faceplate
      // ========================================================================
      const headG = new THREE.Group();
      headG.position.set(0, 2.68, 0.02);
      headG.rotation.x = 0.03;
      group.add(headG);

      // Cranium — wide, flat-topped
      const craniumProfile: [number, number][] = [
        [0.02, -0.23], [0.115, -0.225], [0.165, -0.185], [0.195, -0.12], [0.21, -0.03],
        [0.215, 0.06], [0.208, 0.145], [0.185, 0.215], [0.15, 0.28], [0.1, 0.325], [0.04, 0.35], [0.005, 0.355],
      ];
      for (const p of craniumProfile) {
        if (p[1] > 0.19) p[1] = 0.19 + (p[1] - 0.19) * 0.35;
      }
      const craniumGeo = new THREE.LatheGeometry(craniumProfile.map(([r, y]) => new THREE.Vector2(r, y)), 64);
      const cranium = addTo(headG, craniumGeo, shellMat, [0, 0, 0]);
      cranium.scale.set(1.08, 0.86, 1.0);

      // Faceplate — large gold piece covering the face
      const faceProfile: [number, number][] = [
        [0.12, -0.215], [0.17, -0.175], [0.2, -0.105], [0.215, -0.03], [0.22, 0.06], [0.213, 0.145], [0.2, 0.195], [0.18, 0.23],
      ];
      const faceGeo = new THREE.LatheGeometry(faceProfile.map(([r, y]) => new THREE.Vector2(r, y)), 64, -1.6, 3.2);
      const faceplate = addTo(headG, faceGeo, plateDS, [0, 0, 0]);
      faceplate.scale.set(1.0, 0.86, 1.0);

      // Eye slits — dark recessed boxes with angled glow
      for (const side of [-1, 1]) {
        const eyeSocket = addTo(headG, new THREE.BoxGeometry(0.12, 0.044, 0.014), darkMat, [side * 0.102, 0.06, 0.198], [-0.15, side * -0.38, side * 0.34]);
        const eye = addTo(headG, new THREE.PlaneGeometry(0.1, 0.03), reactorMat, [side * 0.102, 0.06, 0.205], [-0.15, side * -0.38, side * 0.34]);
        eye.castShadow = false;
      }

      // Ear discs
      for (const side of [-1, 1]) {
        addTo(headG, new THREE.CylinderGeometry(0.058, 0.058, 0.034, 28), plateMat, [side * 0.215, 0.0, 0], [0, 0, Math.PI / 2]);
      }

      // Jaw side vents
      for (const side of [-1, 1]) {
        addTo(headG, new THREE.BoxGeometry(0.014, 0.055, 0.032), edgeMat, [side * 0.14, -0.085, 0.13], [0, side * -0.6, 0]);
      }

      // Nose ridge
      addTo(headG, new THREE.BoxGeometry(0.024, 0.11, 0.018), plateMat, [0, 0.0, 0.206], [0.14, 0, 0]);
      // Mouth slit
      addTo(headG, new THREE.BoxGeometry(0.09, 0.014, 0.012), edgeMat, [0, -0.115, 0.184], [0.35, 0, 0]);
      // Chin vent
      addTo(headG, new THREE.BoxGeometry(0.05, 0.02, 0.01), edgeMat, [0, -0.162, 0.17], [0.5, 0, 0]);

      // Dragon Slayer: horns + centre fin
      if (dragon) {
        for (const side of [-1, 1]) {
          addTo(headG, new THREE.ConeGeometry(0.04, 0.26, 20), plateMat, [side * 0.15, 0.3, -0.02], [-0.25, 0, side * -0.55]);
        }
        addTo(headG, new THREE.BoxGeometry(0.016, 0.13, 0.28), plateMat, [0, 0.34, -0.04], [0.25, 0, 0]);
      }

      // ========================================================================
      // Limb helpers — lathe profiles with muscle bulge deform
      // ========================================================================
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

      // ========================================================================
      // ARMS
      // ========================================================================
      for (const side of [-1, 1]) {
        const armG = new THREE.Group();
        armG.position.set(side * 0.52 * bulk, 2.34, 0);
        armG.rotation.z = side * 0.05;
        group.add(armG);

        // Pauldron — layered spherical caps + gold rim trim
        const pR = 0.165 * bulk;
        const pTheta = Math.PI * 0.55;
        const pauldron = addTo(armG, new THREE.SphereGeometry(pR, 56, 28, 0, Math.PI * 2, 0, pTheta), shellDS, [side * 0.02, 0.04, 0], [0, 0, side * -0.14]);
        pauldron.scale.set(1.12, 0.82, 1.02);
        const rimR = pR * Math.sin(pTheta);
        const rimY = pR * Math.cos(pTheta);
        const trim = addTo(pauldron, new THREE.TorusGeometry(rimR, 0.013, 12, 64), plateMat, [0, rimY, 0], [Math.PI / 2, 0, 0]);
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

        // Fist
        const fistG = new THREE.Group();
        fistG.position.set(0, -0.58, 0.005);
        fistG.rotation.x = -0.12;
        elbowG.add(fistG);
        rbox(fistG, 0.185 * limbBulk, 0.18 * limbBulk, 0.2 * limbBulk, 0.05, shellMat, [0, 0, 0]);
        rbox(fistG, 0.17 * limbBulk, 0.1 * limbBulk, 0.09 * limbBulk, 0.035, shellMat, [0, -0.065 * limbBulk, 0.09 * limbBulk], [0.5, 0, 0]);
        rbox(fistG, 0.175 * limbBulk, 0.055 * limbBulk, 0.055 * limbBulk, 0.02, plateMat, [0, -0.03 * limbBulk, 0.11 * limbBulk], [0.35, 0, 0]);
        addTo(fistG, new THREE.CapsuleGeometry(0.038 * limbBulk, 0.08 * limbBulk, 6, 16), shellMat, [-side * 0.092 * limbBulk, -0.02, 0.05], [0.4, 0, side * 0.5]);
        for (let fi = 0; fi < 3; fi++) {
          rbox(fistG, 0.012, 0.07 * limbBulk, 0.02, 0.005, edgeMat, [(fi - 1) * 0.045 * limbBulk, -0.07 * limbBulk, 0.125 * limbBulk], [0.5, 0, 0]);
        }
        if (s.thrusters) {
          const palm = addTo(fistG, new THREE.CircleGeometry(0.045, 28), reactorMat, [0, -0.06 * limbBulk, 0.135 * limbBulk], [0.35, 0, 0]);
          palm.castShadow = false;
        }

        // War Machine: shoulder weapon pod
        if (war) {
          rbox(armG, 0.16, 0.12, 0.36, 0.03, darkMat, [side * 0.03, 0.19, -0.02]);
          for (let i = 0; i < 3; i++) {
            addTo(armG, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 12), edgeMat, [side * 0.03 + (i - 1) * 0.045, 0.19, 0.18], [Math.PI / 2, 0, 0]);
          }
          rbox(armG, 0.05, 0.16, 0.2, 0.015, plateMat, [side * 0.13, 0.12, -0.05]);
        }
      }

      // ========================================================================
      // LEGS
      // ========================================================================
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
        // Boot
        const bootG = new THREE.Group();
        bootG.position.set(side * legX, 0, 0);
        group.add(bootG);
        rbox(bootG, 0.165 * limbBulk, 0.22, 0.21, 0.05, shellMat, [0, 0.2, 0]);
        rbox(bootG, 0.165 * limbBulk, 0.13, 0.3, 0.045, shellMat, [0, 0.085, 0.045]);
        ball(bootG, 0.082 * limbBulk, shellMat, [0, 0.075, 0.17], [1, 0.62, 1.15]);
        rbox(bootG, 0.175 * limbBulk, 0.04, 0.33, 0.015, darkMat, [0, 0.02, 0.05]);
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
    renderer.toneMappingExposure = 0.92;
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

    scene.add(new THREE.HemisphereLight(0xbdd7ff, 0x1a1208, 0.62));
    const key = new THREE.DirectionalLight(0xffe6c0, 2.6);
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
    if (!modelUrl) {
      buildArmor(state);
      fitCamera();
    }
  }, [state, buildArmor, fitCamera, modelUrl]);

  useEffect(() => {
    const scene = sceneRef.current;
    const group = groupRef.current;
    if (!scene || !group) return;
    let cancelled = false;
    if (!modelUrl) {
      if (importedModelRef.current) scene.remove(importedModelRef.current);
      importedModelRef.current = null;
      group.visible = true;
      return;
    }
    setModelError("");
    new GLTFLoader().load(modelUrl, ({ scene: model }) => {
      if (cancelled) return;
      if (importedModelRef.current) scene.remove(importedModelRef.current);
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 2.6 / Math.max(size.x, size.y, size.z, 0.001);
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      scene.add(model);
      importedModelRef.current = model;
      group.visible = false;
      const camera = cameraRef.current;
      if (camera) {
        camera.position.set(0.4, 1.25, 4.4);
        camera.lookAt(0, 1.15, 0);
      }
    }, undefined, () => {
      if (!cancelled) setModelError("Could not load that file. Use a public direct .glb or .gltf download URL.");
    });
    return () => {
      cancelled = true;
      if (modelUrl.startsWith("blob:")) URL.revokeObjectURL(modelUrl);
    };
  }, [modelUrl]);

  const scanModelFiles = (files: FileList | null) => {
    const models = Array.from(files || []).filter((file) => file.name.toLowerCase().endsWith(".glb"));
    setFoundModels(models);
    setModelError(models.length ? "" : "No .glb models found. Download a GLB model and scan again.");
    if (models.length) {
      const preferred = models.find((file) => /iron|armor|armour|suit/i.test(file.name)) || models[0];
      setModelInput(preferred.name);
      setModelUrl(URL.createObjectURL(preferred));
    }
  };

  const chooseFoundModel = (name: string) => {
    const file = foundModels.find((item) => item.name === name);
    if (!file) return;
    setModelInput(file.name);
    setModelUrl(URL.createObjectURL(file));
  };

  const loadModel = () => {
    try {
      const url = new URL(modelInput.trim());
      if (url.protocol !== "https:" || !/\.(glb|gltf)$/i.test(url.pathname)) {
        setModelError("Use an HTTPS direct .glb or .gltf file link.");
        return;
      }
      setModelError("");
      setModelUrl(url.href);
    } catch {
      setModelError("Paste a valid public model file URL.");
    }
  };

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
        <div className="control-group model-source">
          <div className="control-label">REAL MODEL <span>PUBLIC GLB / GLTF LINK</span></div>
          <label className="model-scan">
            SCAN DOWNLOADED MODEL FILES
            <input type="file" accept=".glb,model/gltf-binary" multiple onChange={(event) => scanModelFiles(event.target.files)} />
          </label>
          {foundModels.length > 0 && <select className="model-found-list" aria-label="Choose a discovered model" value={modelInput} onChange={(event) => chooseFoundModel(event.target.value)}>
            {foundModels.map((file, index) => <option key={`${file.name}-${index}`} value={file.name}>{file.name}</option>)}
          </select>}
          <div className="model-source-row">
            <input aria-label="Direct 3D model URL" value={modelInput} onChange={(event) => setModelInput(event.target.value)} placeholder="Or paste a direct .glb/.gltf URL" />
            <button className="save-build" onClick={loadModel}>LOAD LINK</button>
          </div>
          {modelUrl && <button className="model-restore" onClick={() => { setModelUrl(""); setModelInput(""); setModelError(""); setFoundModels([]); }}>RESTORE BUILT-IN SUIT</button>}
          {modelError && <p className="model-error">{modelError}</p>}
          <a className="model-search" href="https://makerworld.com/en/search/models?keyword=iron%20man" target="_blank" rel="noreferrer">FIND MODELS ON MAKERWORLD ↗</a>
        </div>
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
