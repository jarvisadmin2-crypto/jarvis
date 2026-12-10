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
  { id: "MK-III", name: "MK-III · CLASSIC RED & GOLD", shell: "#a61e32", plate: "#cf9b3f", dark: "#14181f", energy: "#22d3ee" },
  { id: "HULKBUSTER", name: "MK-XLIV · HULKBUSTER", shell: "#b01e32", plate: "#d9a83c", dark: "#111827", energy: "#38bdf8" },
  { id: "WAR-MACHINE", name: "WAR MACHINE · MK-II", shell: "#232a35", plate: "#7a1f24", dark: "#0b0e13", energy: "#fbbf24" },
  { id: "STEALTH", name: "STEALTH SUIT · MK-42", shell: "#10151d", plate: "#2b3442", dark: "#05070a", energy: "#22d3ee" },
  { id: "NANOTECH", name: "MK-LXXXV · NANOTECH", shell: "#a61e32", plate: "#d9a83c", dark: "#14181f", energy: "#38bdf8" },
  { id: "DRAGON", name: "DRAGON SLAYER · COMICS", shell: "#6e1420", plate: "#b45309", dark: "#0a0c10", energy: "#f59e0b" },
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
      const shell = new THREE.MeshPhysicalMaterial({ color: shellC, metalness: 0.45, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.22 });
      const shellDS = shell.clone();
      shellDS.side = THREE.DoubleSide;
      const plate = new THREE.MeshPhysicalMaterial({ color: plateC, metalness: 0.85, roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.3 });
      const plateDS = plate.clone();
      plateDS.side = THREE.DoubleSide;
      const dark = new THREE.MeshStandardMaterial({ color: darkC, metalness: 0.7, roughness: 0.45 });
      const edge = new THREE.MeshStandardMaterial({ color: "#0c0d10", metalness: 0.8, roughness: 0.4 });
      const reactorMat = new THREE.MeshBasicMaterial({ color: energyC });
      const glowMat = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.3, side: THREE.DoubleSide });

      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      const ball = (radius: number, material: THREE.Material, position: [number, number, number], scale: [number, number, number] = [1, 1, 1]) => {
        const mesh = add(new THREE.SphereGeometry(radius, 48, 32), material, position);
        mesh.scale.set(...scale);
        return mesh;
      };
      // Curved armour shell wrapping the front of a limb (open partial cylinder)
      const limbShell = (rTop: number, rBottom: number, len: number, material: THREE.Material, position: [number, number, number]) =>
        add(new THREE.CylinderGeometry(rTop, rBottom, len, 32, 1, true, -1.25, 2.5), material, position);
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
      const sx = 1.18 * bulk;
      const sz = 0.8 * bulk;

      // ---- Stage: floor disc + display ring ----
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(0.82, 64),
        new THREE.MeshBasicMaterial({ color: "#0a1622", transparent: true, opacity: 0.55 })
      );
      floor.position.set(0, -1.03, 0);
      floor.rotation.x = -Math.PI / 2;
      stage.add(floor);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.012, 10, 96),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.5 })
      );
      ring.position.set(0, -1.025, 0);
      ring.rotation.x = Math.PI / 2;
      stage.add(ring);

      // ---- TORSO: lathe-turned shell, wide chest tapering to waist ----
      lathe(
        [
          [0.001, -0.22], [0.2, -0.21], [0.27, -0.16], [0.295, -0.05], [0.285, 0.08],
          [0.27, 0.2], [0.275, 0.32], [0.3, 0.45], [0.335, 0.6], [0.37, 0.78],
          [0.39, 0.95], [0.385, 1.08], [0.35, 1.2], [0.29, 1.3], [0.21, 1.36],
          [0.13, 1.4], [0.001, 1.42],
        ],
        shell, 0, Math.PI * 2, sx, sz
      );
      // Gold chest shell (curved partial lathe hugging the torso)
      lathe(
        [
          [0.332, 0.5], [0.36, 0.62], [0.39, 0.78], [0.408, 0.92],
          [0.408, 1.02], [0.392, 1.12], [0.363, 1.21], [0.315, 1.29],
        ],
        plateDS, -1.75, 3.5, sx, sz
      );
      // Dark segmented abs shell
      lathe(
        [[0.286, 0.16], [0.287, 0.28], [0.304, 0.4], [0.33, 0.52]],
        dark, -1.6, 3.2, sx, sz
      );
      // Belt + buckle
      const belt = add(new THREE.TorusGeometry(0.29, 0.03, 12, 64), dark, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
      belt.scale.set(sx, sz, 1);
      add(new THREE.BoxGeometry(0.1, 0.055, 0.025), plate, [0, 0.34, 0.25 * bulk]);
      // Codpiece
      ball(0.16, shell, [0, 0.12, 0.16 * bulk], [1.0 * bulk, 0.75, 0.55 * bulk]);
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
        add(new THREE.TorusGeometry(0.11, 0.018, 12, 48), plate, [0, 0.95, 0.33 * bulk]);
        const core = add(new THREE.CircleGeometry(0.095, 48), reactorMat, [0, 0.95, 0.335 * bulk]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.17, 48), glowMat, [0, 0.95, 0.328 * bulk]);
        glowDisc.castShadow = false;
        const reactorLight = new THREE.PointLight(energyC, 1.6, 1.4);
        reactorLight.position.set(0, 0.95, 0.55 * bulk);
        group.add(reactorLight);
      }

      // ---- NECK + GORGET ----
      add(new THREE.CylinderGeometry(0.1, 0.115, 0.2, 24), dark, [0, 1.42, 0]);
      const gorget = add(new THREE.TorusGeometry(0.19, 0.04, 12, 48), shell, [0, 1.36, 0], [Math.PI / 2, 0, 0]);
      gorget.scale.set(1.15 * bulk, 0.85 * bulk, 1);

      // ---- HELMET ----
      const headY = 1.68;
      ball(0.24, shell, [0, headY, 0], [0.86, 1.06, 0.94]);
      // Gold faceplate: spherical patch wrapping the front of the cranium
      const face = add(
        new THREE.SphereGeometry(0.253, 56, 40, Math.PI / 2 - 0.95, 1.9, 1.02, 1.55),
        plateDS, [0, headY, 0]
      );
      face.scale.set(0.86, 1.06, 0.94);
      // Eyes: angled glowing slits
      for (const side of [-1, 1]) {
        const eye = add(new THREE.PlaneGeometry(0.08, 0.024), reactorMat, [side * 0.095, 1.74, 0.2], [0, side * 0.42, side * 0.32]);
        eye.castShadow = false;
        // Ear discs
        add(new THREE.CylinderGeometry(0.065, 0.065, 0.035, 24), plate, [side * 0.205, 1.66, 0], [0, 0, Math.PI / 2]);
        // Jaw vents
        add(new THREE.BoxGeometry(0.02, 0.05, 0.06), edge, [side * 0.17, 1.54, 0.09], [0, side * -0.5, 0]);
      }
      // Nose ridge + mouth slit
      add(new THREE.BoxGeometry(0.032, 0.13, 0.02), plate, [0, 1.65, 0.232], [0.12, 0, 0]);
      add(new THREE.BoxGeometry(0.1, 0.016, 0.012), edge, [0, 1.56, 0.205], [0.35, 0, 0]);
      // Dragon Slayer: horns + centre fin
      if (dragon) {
        for (const side of [-1, 1]) {
          add(new THREE.ConeGeometry(0.042, 0.26, 16), plate, [side * 0.155, 1.9, -0.04], [-0.35, 0, side * -0.55]);
        }
        add(new THREE.BoxGeometry(0.018, 0.15, 0.34), plate, [0, 1.93, -0.06], [0.25, 0, 0]);
      }

      // ---- ARMS ----
      for (const side of [-1, 1]) {
        const shX = 0.47 * bulk;
        // Pauldron dome + gold trim ring
        const dome = add(new THREE.SphereGeometry(0.23 * bulk, 48, 32, 0, Math.PI * 2, 0, 1.85), shell, [side * shX, 1.16, 0]);
        dome.scale.set(1.25, 0.95, 1.15);
        const trim = add(new THREE.TorusGeometry(0.221 * bulk, 0.016, 10, 56), plate, [side * shX, 1.1, 0], [Math.PI / 2, 0, 0]);
        trim.scale.set(1.25, 1.15, 1);
        // Shoulder joint
        ball(0.115 * bulk, dark, [side * shX, 1.08, 0]);
        // Upper arm: dark core + red shell
        add(new THREE.CylinderGeometry(0.1 * limbR, 0.082 * limbR, 0.36, 24), dark, [side * 0.49 * bulk, 0.88, 0]);
        limbShell(0.112 * limbR, 0.094 * limbR, 0.34, shellDS, [side * 0.49 * bulk, 0.88, 0]);
        // Elbow
        ball(0.082 * limbR, dark, [side * 0.5 * bulk, 0.68, 0]);
        // Forearm: dark core + red shell
        add(new THREE.CylinderGeometry(0.09 * limbR, 0.072 * limbR, 0.34, 24), dark, [side * 0.51 * bulk, 0.48, 0]);
        limbShell(0.102 * limbR, 0.084 * limbR, 0.32, shellDS, [side * 0.51 * bulk, 0.48, 0]);
        // Fist + palm repulsor
        ball(0.082 * limbR, shell, [side * 0.51 * bulk, 0.26, 0.01], [1.05, 0.95, 1.05]);
        if (s.thrusters) {
          const palm = add(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 24), reactorMat, [side * 0.51 * bulk, 0.24, 0.09 * limbR], [Math.PI / 2, 0, 0]);
          palm.castShadow = false;
        }
        // War Machine: shoulder weapon pod with barrels
        if (war) {
          add(new THREE.BoxGeometry(0.16, 0.12, 0.36), dark, [side * shX, 1.34, -0.03]);
          for (let i = 0; i < 3; i++) {
            add(new THREE.CylinderGeometry(0.017, 0.017, 0.09, 10), edge, [side * shX + (i - 1) * 0.045, 1.34, 0.17], [Math.PI / 2, 0, 0]);
          }
        }
      }

      // ---- LEGS ----
      for (const side of [-1, 1]) {
        const legX = 0.17 * bulk;
        // Hip joint + thigh
        ball(0.12 * limbR, dark, [side * legX, 0.16, 0]);
        add(new THREE.CylinderGeometry(0.135 * limbR, 0.105 * limbR, 0.48, 24), dark, [side * legX, -0.06, 0]);
        limbShell(0.148 * limbR, 0.118 * limbR, 0.46, shellDS, [side * legX, -0.06, 0]);
        // Knee + cap
        ball(0.09 * limbR, dark, [side * legX, -0.34, 0.01]);
        ball(0.07 * limbR, shell, [side * legX, -0.34, 0.06], [1, 0.8, 0.6]);
        // Shin: dark core + gold shell
        add(new THREE.CylinderGeometry(0.1 * limbR, 0.08 * limbR, 0.42, 24), dark, [side * legX, -0.58, 0]);
        limbShell(0.112 * limbR, 0.092 * limbR, 0.4, plateDS, [side * legX, -0.58, 0]);
        // Ankle + boot
        ball(0.068 * limbR, dark, [side * legX, -0.82, 0]);
        add(new THREE.BoxGeometry(0.15 * limbR, 0.1, 0.27), shell, [side * legX, -0.94, 0.03]);
        ball(0.075 * limbR, shell, [side * legX, -0.95, 0.15], [1, 0.62, 1.1]);
        add(new THREE.BoxGeometry(0.16 * limbR, 0.035, 0.3), dark, [side * legX, -1.005, 0.04]);
        // Boot thruster
        if (s.thrusters) {
          add(new THREE.CylinderGeometry(0.05, 0.042, 0.1, 20), dark, [side * legX, -0.96, -0.12], [Math.PI / 2, 0, 0]);
          const bring = add(new THREE.RingGeometry(0.028, 0.05, 20), reactorMat, [side * legX, -0.96, -0.175], [0, Math.PI, 0]);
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
    scene.environmentIntensity = 0.22;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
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
