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
  { id: "MK-III", name: "MK-III · CLASSIC RED & GOLD", shell: "#b52e3d", plate: "#dfaa56", dark: "#0f1720", energy: "#22d3ee" },
  { id: "HULKBUSTER", name: "MK-XLIV · HULKBUSTER", shell: "#c41e3a", plate: "#f5c542", dark: "#111827", energy: "#38bdf8" },
  { id: "WAR-MACHINE", name: "WAR MACHINE · MK-II", shell: "#1e3a8a", plate: "#b91c1c", dark: "#0f172a", energy: "#fbbf24" },
  { id: "STEALTH", name: "STEALTH SUIT · MK-42", shell: "#0f172a", plate: "#334155", dark: "#020617", energy: "#22d3ee" },
  { id: "NANOTECH", name: "MK-LXXXV · NANOTECH", shell: "#b52e3d", plate: "#fbbf24", dark: "#0f1720", energy: "#38bdf8" },
  { id: "DRAGON", name: "DRAGON SLAYER · COMICS", shell: "#7f1d1d", plate: "#b45309", dark: "#020617", energy: "#f59e0b" },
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
    const dist = Math.max(fitH, fitW) * 1.18;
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

      while (group.children.length) group.remove(group.children[0]);
      while (stage.children.length) stage.remove(stage.children[0]);

      const [shellC, plateC, darkC, energyC] = colors;
      const shell = new THREE.MeshPhysicalMaterial({ color: shellC, metalness: 0.55, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.18 });
      const plate = new THREE.MeshPhysicalMaterial({ color: plateC, metalness: 0.6, roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.15 });
      const dark = new THREE.MeshStandardMaterial({ color: darkC, metalness: 0.8, roughness: 0.35 });
      const edge = new THREE.MeshStandardMaterial({ color: "#1a0d10", metalness: 0.85, roughness: 0.3 });
      const reactorMat = new THREE.MeshBasicMaterial({ color: energyC });
      const glowMat = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.35, side: THREE.DoubleSide });

      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], rotation?: [number, number, number]) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      const sphere = (radius: number, material: THREE.Material, position: [number, number, number], scale: [number, number, number] = [1, 1, 1]) => {
        const mesh = add(new THREE.SphereGeometry(radius, 48, 32), material, position);
        mesh.scale.set(...scale);
        return mesh;
      };
      const capsule = (radius: number, length: number, material: THREE.Material, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]) =>
        add(new THREE.CapsuleGeometry(radius, length, 12, 24), material, position, rotation);
      const plateShape = (points: [number, number][], material: THREE.Material, z: number, depth = 0.08) => {
        const shape = new THREE.Shape();
        shape.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
        shape.closePath();
        const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.02, bevelThickness: 0.02 });
        return add(geometry, material, [0, 0, z]);
      };

      const id = s.preset.id;
      const hulk = id === "HULKBUSTER";
      const war = id === "WAR-MACHINE";
      const dragon = id === "DRAGON";
      const bulk = hulk ? 1.45 : war ? 1.18 : 1;
      const limbR = hulk ? 1.5 : war ? 1.2 : 1;

      // Stage: halo + floor disc
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.012, 10, 120),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.45 })
      );
      halo.position.set(0, 0.02, -0.35);
      halo.scale.y = 1.25;
      stage.add(halo);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(0.85, 64),
        new THREE.MeshBasicMaterial({ color: "#07111b", transparent: true, opacity: 0.4 })
      );
      floor.position.set(0, -1.28, -0.1);
      floor.rotation.x = -Math.PI / 2;
      stage.add(floor);

      // ---- TORSO: lathe-turned rounded shell ----
      const torsoPts: THREE.Vector2[] = [];
      const profile: [number, number][] = [
        [0.001, -0.55], [0.16, -0.54], [0.24, -0.48], [0.27, -0.38], [0.26, -0.28],
        [0.24, -0.18], [0.26, -0.05], [0.3, 0.08], [0.33, 0.22], [0.34, 0.36],
        [0.32, 0.48], [0.28, 0.58], [0.22, 0.66], [0.15, 0.71], [0.001, 0.73],
      ];
      profile.forEach(([x, y]) => torsoPts.push(new THREE.Vector2(x, y)));
      const torso = add(new THREE.LatheGeometry(torsoPts, 48), shell, [0, 0.35, 0]);
      torso.scale.set(1.15 * bulk, 1, 0.82 * bulk);

      // Chest plate (gold) — curved extrude hugging the chest
      plateShape(
        [[-0.3, 0.95], [-0.24, 1.08], [-0.1, 1.14], [0.1, 1.14], [0.24, 1.08], [0.3, 0.95], [0.26, 0.78], [0.12, 0.7], [-0.12, 0.7], [-0.26, 0.78]],
        plate, 0.22, 0.07
      );
      // Abs plate
      plateShape([[-0.2, 0.68], [0.2, 0.68], [0.18, 0.48], [-0.18, 0.48]], plate, 0.2, 0.06);
      // Pelvis / codpiece
      plateShape(
        [[-0.24, 0.46], [0.24, 0.46], [0.22, 0.28], [0.12, 0.18], [-0.12, 0.18], [-0.22, 0.28]],
        shell, 0.18, 0.08
      );
      // Back plate + backpack
      plateShape([[-0.26, 1.0], [0.26, 1.0], [0.24, 0.7], [-0.24, 0.7]], shell, -0.3, 0.06);
      add(new THREE.BoxGeometry(0.34, 0.5, 0.14), dark, [0, 0.85, -0.34]);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(0.28, 0.05, 0.03), plate, [0, 0.98 - i * 0.12, -0.42]);
      }

      // Arc reactor — circular, movie-accurate
      if (s.reactor) {
        add(new THREE.TorusGeometry(0.11, 0.018, 12, 48), plate, [0, 0.92, 0.3]);
        const core = add(new THREE.CircleGeometry(0.095, 48), reactorMat, [0, 0.92, 0.295]);
        core.castShadow = false;
        const glowDisc = add(new THREE.CircleGeometry(0.16, 48), glowMat, [0, 0.92, 0.29]);
        glowDisc.castShadow = false;
        const reactorLight = new THREE.PointLight(energyC, 1.6, 1.4);
        reactorLight.position.set(0, 0.92, 0.55);
        group.add(reactorLight);
      }

      // ---- HELMET ----
      add(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 24), dark, [0, 1.12, 0]);
      sphere(0.21, shell, [0, 1.38, 0], [0.88, 1.08, 0.92]);
      const face = sphere(0.205, plate, [0, 1.36, 0.045], [0.82, 1.02, 0.88]);
      face.scale.z = 0.88;
      plateShape([[-0.16, 1.5], [0.16, 1.5], [0.14, 1.44], [-0.14, 1.44]], plate, 0.2, 0.05);
      plateShape([[-0.13, 1.44], [-0.04, 1.42], [-0.05, 1.39], [-0.13, 1.4]], reactorMat, 0.21, 0.015);
      plateShape([[0.13, 1.44], [0.04, 1.42], [0.05, 1.39], [0.13, 1.4]], reactorMat, 0.21, 0.015);
      plateShape([[-0.035, 1.42], [0.035, 1.42], [0.025, 1.3], [0, 1.28], [-0.025, 1.3]], plate, 0.22, 0.03);
      plateShape([[-0.09, 1.27], [0.09, 1.27], [0.07, 1.24], [-0.07, 1.24]], edge, 0.2, 0.02);
      plateShape([[-0.12, 1.24], [0.12, 1.24], [0.09, 1.18], [0, 1.16], [-0.09, 1.18]], plate, 0.18, 0.04);
      for (const side of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 24), plate, [side * 0.185, 1.36, 0], [0, 0, Math.PI / 2]);
      }
      // Dragon Slayer: horned helmet fins
      if (dragon) {
        for (const side of [-1, 1]) {
          const horn = add(new THREE.ConeGeometry(0.045, 0.22, 16), plate, [side * 0.16, 1.62, -0.02], [0, 0, side * -0.5]);
          horn.castShadow = true;
        }
      }

      // ---- ARMS ----
      for (const side of [-1, 1]) {
        sphere(0.19 * bulk, shell, [side * 0.38 * bulk, 1.02, 0], [1.25, 0.95, 1.1]);
        sphere(0.16 * bulk, plate, [side * 0.4 * bulk, 1.06, 0.02], [1.2, 0.8, 1.05]);
        capsule(0.085 * limbR, 0.22, dark, [side * 0.46 * bulk, 0.78, 0], [0, 0, side * -0.1]);
        plateShape(
          [[side * 0.38, 0.92], [side * 0.54, 0.94], [side * 0.56, 0.72], [side * 0.44, 0.66], [side * 0.38, 0.78]],
          shell, 0.1, 0.07
        );
        sphere(0.09 * limbR, edge, [side * 0.48 * bulk, 0.6, 0.01], [1, 0.9, 1]);
        capsule(0.08 * limbR, 0.2, dark, [side * 0.5 * bulk, 0.42, 0.02], [0, 0, side * -0.04]);
        plateShape(
          [[side * 0.42, 0.54], [side * 0.58, 0.54], [side * 0.59, 0.32], [side * 0.5, 0.26], [side * 0.42, 0.34]],
          plate, 0.11, 0.08
        );
        if (s.thrusters) {
          const palm = add(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 24), reactorMat, [side * 0.5 * bulk, 0.24, 0.06], [Math.PI / 2, 0, 0]);
          palm.castShadow = false;
        }
        sphere(0.085 * limbR, shell, [side * 0.5 * bulk, 0.2, 0.03], [1.05, 0.85, 0.95]);

        // War Machine: shoulder weapon pods
        if (war) {
          add(new THREE.BoxGeometry(0.16, 0.12, 0.3), dark, [side * 0.42, 1.22, -0.02]);
          for (let i = 0; i < 3; i++) {
            add(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 10), edge, [side * 0.42 + (i - 1) * 0.045, 1.22, 0.15], [Math.PI / 2, 0, 0]);
          }
        }
      }

      // ---- LEGS ----
      for (const side of [-1, 1]) {
        capsule(0.1 * limbR, 0.24, dark, [side * 0.14 * bulk, -0.02, 0]);
        plateShape(
          [[side * 0.05, 0.14], [side * 0.23, 0.15], [side * 0.25, -0.1], [side * 0.17, -0.22], [side * 0.05, -0.16]],
          shell, 0.09, 0.09
        );
        sphere(0.09 * limbR, plate, [side * 0.14 * bulk, -0.26, 0.04], [1, 0.85, 0.9]);
        capsule(0.09 * limbR, 0.24, dark, [side * 0.14 * bulk, -0.48, -0.01]);
        plateShape(
          [[side * 0.06, -0.34], [side * 0.22, -0.35], [side * 0.22, -0.6], [side * 0.15, -0.7], [side * 0.06, -0.66]],
          shell, 0.1, 0.1
        );
        plateShape(
          [[side * 0.09, -0.4], [side * 0.19, -0.41], [side * 0.19, -0.62], [side * 0.1, -0.65]],
          plate, 0.2, 0.04
        );
        add(new THREE.BoxGeometry(0.17 * limbR, 0.09, 0.28), dark, [side * 0.14 * bulk, -0.78, 0.05]);
        add(new THREE.BoxGeometry(0.16 * limbR, 0.03, 0.27), plate, [side * 0.14 * bulk, -0.72, 0.06]);
        if (s.thrusters) {
          add(new THREE.CylinderGeometry(0.055, 0.04, 0.12, 20), dark, [side * 0.14 * bulk, -0.88, 0.02], [Math.PI / 2, 0, 0]);
          const ring = add(new THREE.RingGeometry(0.03, 0.055, 20), reactorMat, [side * 0.14 * bulk, -0.88, 0.09], [Math.PI / 2, 0, 0]);
          ring.castShadow = false;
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
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room).texture;
    scene.environmentIntensity = 0.3;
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
        <div ref={host} style={{ width: "100%", height: "100%" }} />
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
