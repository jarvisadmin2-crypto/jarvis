import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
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
};

const DEFAULT_STATE: BuildState = {
  preset: PRESETS[0],
  shell: PRESETS[0].shell,
  plate: PRESETS[0].plate,
  dark: PRESETS[0].dark,
  energy: PRESETS[0].energy,
  reactor: true,
  thrusters: true,
};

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
            mats.forEach((m) => m.dispose());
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
      const shell = new THREE.MeshPhysicalMaterial({ color: shellC, metalness: 0.45, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 });
      const shellDS = shell.clone();
      shellDS.side = THREE.DoubleSide;
      const plate = new THREE.MeshPhysicalMaterial({ color: plateC, metalness: 0.88, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.7 });
      const plateDS = plate.clone();
      plateDS.side = THREE.DoubleSide;
      const dark = new THREE.MeshStandardMaterial({ color: darkC, metalness: 0.7, roughness: 0.45 });
      const edge = new THREE.MeshStandardMaterial({ color: "#0c0d10", metalness: 0.8, roughness: 0.4 });
      const reactorMat = new THREE.MeshBasicMaterial({ color: energyC });
      const glowMat = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.22, side: THREE.DoubleSide });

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
      // Curved armour shell wrapping the front of a limb (open partial cylinder, front = +Z)
      const limbShell = (parent: THREE.Object3D, rTop: number, rBottom: number, len: number, material: THREE.Material, position: [number, number, number]) =>
        addTo(parent, new THREE.CylinderGeometry(rTop, rBottom, len, 32, 1, true, -1.25, 2.5), material, position);
      const lathe = (profile: [number, number][], material: THREE.Material, phiStart: number, phiLength: number, scaleX: number, scaleZ: number) => {
        const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
        const mesh = add(new THREE.LatheGeometry(pts, 56, phiStart, phiLength), material, [0, 0, 0]);
        mesh.scale.set(scaleX, 1, scaleZ);
        return mesh;
      };

      const id = s.preset.id;
      const hulk = id === "HULKBUSTER";
      const war = id === "WAR-MACHINE";
      const dragon = id === "DRAGON";
      const bulk = hulk ? 1.45 : war ? 1.15 : 1;
      const limbR = hulk ? 1.5 : war ? 1.2 : 1;
      const sx = 1.28 * bulk;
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

      // ---- TORSO: lathe-turned shell, wide chest tapering to waist ----
      lathe(
        [
          [0.001, 0.08], [0.17, 0.09], [0.24, 0.14], [0.265, 0.24], [0.255, 0.36],
          [0.24, 0.48], [0.255, 0.6], [0.285, 0.74], [0.32, 0.9], [0.35, 1.05],
          [0.365, 1.18], [0.35, 1.3], [0.3, 1.38], [0.22, 1.44], [0.13, 1.48], [0.001, 1.5],
        ],
        shell, 0, Math.PI * 2, sx, sz
      );
      // Red chest shell — upper chest only, gold abs stay visible below (MK-III scheme)
      lathe(
        [
          [0.315, 0.78], [0.335, 0.9], [0.365, 1.05], [0.38, 1.18], [0.365, 1.3], [0.33, 1.38],
        ],
        shellDS, -1.35, 2.7, sx, sz
      );
      // Gold trim band where chest meets abs
      lathe([[0.308, 0.72], [0.313, 0.76]], plateDS, -1.3, 2.6, sx, sz);
      // Sculpted pectorals over the chest shell — wide, flat, hugging the chest curve
      for (const side of [-1, 1]) {
        const pec = ball(group, 0.17, shell, [side * 0.175 * bulk, 1.13, 0.24 * bulk], [1.15, 0.62, 0.4]);
        pec.rotation.set(-0.15, side * -0.35, side * 0.05);
      }
      // Gold trim line under the pecs
      lathe([[0.368, 1.015], [0.372, 1.05]], plateDS, -1.2, 2.4, sx, sz);
      // Gold segmented abs shell with dark groove rings
      lathe(
        [[0.26, 0.44], [0.26, 0.56], [0.275, 0.66], [0.305, 0.76]],
        plateDS, -1.45, 2.9, sx, sz
      );
      lathe([[0.264, 0.545], [0.266, 0.575]], dark, -1.45, 2.9, sx, sz);
      lathe([[0.278, 0.645], [0.28, 0.675]], dark, -1.45, 2.9, sx, sz);
      // Belt band hugging the waist + buckle
      lathe([[0.262, 0.32], [0.267, 0.36], [0.259, 0.4]], dark, 0, Math.PI * 2, sx, sz);
      add(new THREE.BoxGeometry(0.1, 0.05, 0.025), plate, [0, 0.36, 0.215 * bulk]);
      // Codpiece — flattened, subtle
      ball(group, 0.14, shell, [0, 0.14, 0.12 * bulk], [0.95 * bulk, 0.7, 0.5]);
      // Backpack + tanks + nozzles
      add(new THREE.BoxGeometry(0.34, 0.52, 0.13), dark, [0, 0.94, -0.3 * bulk]);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(0.24, 0.045, 0.02), plate, [0, 1.08 - i * 0.13, -0.372 * bulk]);
      }
      for (const side of [-1, 1]) {
        add(new THREE.CapsuleGeometry(0.045, 0.3, 8, 16), plate, [side * 0.115, 0.94, -0.385 * bulk]);
        add(new THREE.CylinderGeometry(0.032, 0.038, 0.09, 16), dark, [side * 0.115, 1.24, -0.36 * bulk], [0.3, 0, 0]);
      }

      // Arc reactor — circular ring + glowing core on the chest
      if (s.reactor) {
        add(new THREE.TorusGeometry(0.1, 0.017, 12, 48), plate, [0, 0.9, 0.268 * bulk]);
        const core = add(new THREE.CircleGeometry(0.086, 48), reactorMat, [0, 0.9, 0.272 * bulk]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.155, 48), glowMat, [0, 0.9, 0.264 * bulk]);
        glowDisc.castShadow = false;
        const reactorLight = new THREE.PointLight(energyC, 1.6, 1.4);
        reactorLight.position.set(0, 0.9, 0.55 * bulk);
        group.add(reactorLight);
      }

      // ---- NECK + GORGET ----
      add(new THREE.CylinderGeometry(0.1, 0.115, 0.18, 24), dark, [0, 1.49, 0]);
      const gorget = add(new THREE.TorusGeometry(0.19, 0.035, 12, 48), shell, [0, 1.44, 0], [Math.PI / 2, 0, 0]);
      gorget.scale.set(1.15 * bulk, 0.85 * bulk, 1);

      // ---- HELMET (grouped, slight menacing downward tilt) ----
      const headG = new THREE.Group();
      headG.position.set(0, 1.56, 0);
      headG.rotation.x = 0.08;
      group.add(headG);
      // Cranium (centre local y = 0.16) — smaller head for heroic proportions
      ball(headG, 0.225, shell, [0, 0.16, 0], [0.88, 1.05, 0.95]);
      // Gold faceplate: spherical patch wrapping the front of the cranium
      const face = addTo(
        headG,
        new THREE.SphereGeometry(0.237, 56, 40, Math.PI / 2 - 0.92, 1.84, 0.95, 1.5),
        plateDS, [0, 0.16, 0]
      );
      face.scale.set(0.88, 1.05, 0.95);
      // Brow ridge — angled gold bar above the eyes
      addTo(headG, new THREE.BoxGeometry(0.3, 0.045, 0.05), plate, [0, 0.27, 0.185], [0.35, 0, 0]);
      // Cheek plates — angled gold panels framing the jaw
      for (const side of [-1, 1]) {
        const cheek = ball(headG, 0.1, plate, [side * 0.13, 0.1, 0.15], [0.75, 1.1, 0.55]);
        cheek.rotation.set(0.1, side * -0.5, side * 0.15);
      }
      // Jaw plate + chin vent
      ball(headG, 0.13, plate, [0, 0.02, 0.13], [1.05, 0.6, 0.6]);
      addTo(headG, new THREE.BoxGeometry(0.07, 0.03, 0.02), edge, [0, 0.0, 0.2], [0.3, 0, 0]);
      // Eyes: angled glowing slits sitting proud of the faceplate surface
      for (const side of [-1, 1]) {
        const eye = addTo(headG, new THREE.PlaneGeometry(0.085, 0.028), reactorMat, [side * 0.09, 0.215, 0.21], [-0.15, side * 0.5, side * 0.35]);
        eye.castShadow = false;
        // Ear discs
        addTo(headG, new THREE.CylinderGeometry(0.055, 0.055, 0.035, 24), plate, [side * 0.2, 0.14, 0], [0, 0, Math.PI / 2]);
        // Jaw vents
        addTo(headG, new THREE.BoxGeometry(0.02, 0.06, 0.045), edge, [side * 0.155, 0.04, 0.11], [0, side * 0.8, 0]);
      }
      // Nose ridge + mouth slit
      addTo(headG, new THREE.BoxGeometry(0.028, 0.13, 0.02), plate, [0, 0.15, 0.22], [0.18, 0, 0]);
      addTo(headG, new THREE.BoxGeometry(0.1, 0.016, 0.015), edge, [0, 0.04, 0.2], [-0.45, 0, 0]);
      // Dragon Slayer: horns + centre fin
      if (dragon) {
        for (const side of [-1, 1]) {
          addTo(headG, new THREE.ConeGeometry(0.04, 0.24, 16), plate, [side * 0.145, 0.38, -0.03], [-0.3, 0, side * -0.5]);
        }
        addTo(headG, new THREE.BoxGeometry(0.018, 0.13, 0.27), plate, [0, 0.4, -0.05], [0.3, 0, 0]);
      }

      // ---- ARMS (shoulder pivot groups, slight outward tilt + elbow bend) ----
      for (const side of [-1, 1]) {
        const armG = new THREE.Group();
        armG.position.set(side * 0.46 * bulk, 1.18, 0);
        armG.rotation.z = side * 0.1;
        group.add(armG);

        // Pauldron — layered plates: main dome + lower lappet + gold trim ring
        const dome = addTo(armG, new THREE.SphereGeometry(0.175 * bulk, 48, 32), shell, [side * 0.04, 0.03, 0]);
        dome.scale.set(1.25, 0.55, 1.15);
        const lappet = addTo(armG, new THREE.SphereGeometry(0.16 * bulk, 48, 32), shell, [side * 0.045, -0.06, 0]);
        lappet.scale.set(1.2, 0.45, 1.1);
        const trim = addTo(armG, new THREE.TorusGeometry(0.17 * bulk, 0.016, 10, 56), plate, [side * 0.04, -0.05, 0], [Math.PI / 2, 0, 0]);
        trim.scale.set(1.25, 1.15, 1);
        // Shoulder joint
        ball(armG, 0.11 * bulk, dark, [0, 0, 0]);
        // Upper arm: dark core + red shell
        addTo(armG, new THREE.CylinderGeometry(0.095 * limbR, 0.08 * limbR, 0.42, 24), dark, [side * 0.02, -0.28, 0]);
        limbShell(armG, 0.107 * limbR, 0.092 * limbR, 0.4, shellDS, [side * 0.02, -0.28, 0]);

        // Elbow pivot, forearm bent slightly forward
        const elbowG = new THREE.Group();
        elbowG.position.set(side * 0.03, -0.52, 0);
        elbowG.rotation.x = -0.16;
        armG.add(elbowG);
        ball(elbowG, 0.075 * limbR, dark, [0, 0, 0]);
        // Forearm: dark core + bulky gold gauntlet shell (classic MK-III)
        addTo(elbowG, new THREE.CylinderGeometry(0.085 * limbR, 0.07 * limbR, 0.4, 24), dark, [0, -0.22, 0]);
        limbShell(elbowG, 0.115 * limbR, 0.1 * limbR, 0.38, plateDS, [0, -0.22, 0]);
        // Fist + thumb + knuckle plate + palm repulsor
        ball(elbowG, 0.1 * limbR, shell, [0, -0.52, 0.01], [1.15, 1.0, 1.25]);
        ball(elbowG, 0.04 * limbR, shell, [-side * 0.07, -0.49, 0.055]);
        addTo(elbowG, new THREE.BoxGeometry(0.14 * limbR, 0.055, 0.07), shell, [0, -0.54, 0.08]);
        if (s.thrusters) {
          const palm = addTo(elbowG, new THREE.CylinderGeometry(0.038, 0.038, 0.018, 24), reactorMat, [0, -0.5, 0.105], [Math.PI / 2, 0, 0]);
          palm.castShadow = false;
        }

        // War Machine: shoulder weapon pod with barrels
        if (war) {
          addTo(armG, new THREE.BoxGeometry(0.15, 0.11, 0.34), dark, [side * 0.03, 0.17, -0.03]);
          for (let i = 0; i < 3; i++) {
            addTo(armG, new THREE.CylinderGeometry(0.017, 0.017, 0.09, 10), edge, [side * 0.03 + (i - 1) * 0.045, 0.17, 0.16], [Math.PI / 2, 0, 0]);
          }
        }
      }

      // ---- LEGS ----
      for (const side of [-1, 1]) {
        const legX = 0.16 * bulk;
        // Hip joint + thigh: dark core + red shell
        ball(group, 0.115 * limbR, dark, [side * legX, 0.18, 0]);
        add(new THREE.CylinderGeometry(0.13 * limbR, 0.105 * limbR, 0.56, 24), dark, [side * legX, -0.15, 0]);
        limbShell(group, 0.143 * limbR, 0.118 * limbR, 0.54, shellDS, [side * legX, -0.15, 0]);
        // Knee + plate
        ball(group, 0.085 * limbR, dark, [side * legX, -0.46, 0.01]);
        ball(group, 0.075 * limbR, shell, [side * legX, -0.46, 0.06], [1.05, 0.85, 0.55]);
        // Shin: dark core + gold shell
        add(new THREE.CylinderGeometry(0.1 * limbR, 0.08 * limbR, 0.52, 24), dark, [side * legX, -0.76, 0]);
        limbShell(group, 0.118 * limbR, 0.098 * limbR, 0.5, plateDS, [side * legX, -0.76, 0]);
        // Ankle + boot + toe + sole
        ball(group, 0.065 * limbR, dark, [side * legX, -1.04, 0]);
        add(new THREE.BoxGeometry(0.125 * limbR, 0.085, 0.24), shell, [side * legX, -1.13, 0.03]);
        ball(group, 0.062 * limbR, shell, [side * legX, -1.14, 0.13], [1, 0.6, 1.1]);
        add(new THREE.BoxGeometry(0.135 * limbR, 0.03, 0.27), dark, [side * legX, -1.19, 0.04]);
        // Boot thruster at the heel
        if (s.thrusters) {
          add(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 20), dark, [side * legX, -1.13, -0.1], [Math.PI / 2, 0, 0]);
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
    scene.environmentIntensity = 0.45;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const key = new THREE.DirectionalLight(0xffe2b0, 3.2);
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
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);

    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      const r = rotRef.current;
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
