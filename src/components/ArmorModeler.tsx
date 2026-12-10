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

  // Three.js refs — created once, reused
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const stageRef = useRef<THREE.Group | null>(null);
  const frameRef = useRef<number>(0);

  const colors = useMemo(() => [state.shell, state.plate, state.dark, state.energy], [state.shell, state.plate, state.dark, state.energy]);

  const buildArmor = useCallback(
    (s: BuildState) => {
      const scene = sceneRef.current;
      const group = groupRef.current;
      const stage = stageRef.current;
      if (!scene || !group || !stage) return;

      // Clear existing armor meshes
      while (group.children.length) group.remove(group.children[0]);
      while (stage.children.length) stage.remove(stage.children[0]);

      const [shellC, plateC, darkC, energyC] = colors;
      const shell = new THREE.MeshPhysicalMaterial({ color: shellC, metalness: 0.5, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.15 });
      const backShell = shell.clone();
      backShell.side = THREE.DoubleSide;
      const plate = new THREE.MeshPhysicalMaterial({ color: plateC, metalness: 0.55, roughness: 0.22, clearcoat: 0.65, clearcoatRoughness: 0.12 });
      const dark = new THREE.MeshStandardMaterial({ color: darkC, metalness: 0.75, roughness: 0.3 });
      const edge = new THREE.MeshStandardMaterial({ color: "#3a141a", metalness: 0.8, roughness: 0.25 });
      const reactor = new THREE.MeshBasicMaterial({ color: energyC });
      const glow = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.4, side: THREE.DoubleSide });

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
      const plateShape = (points: [number, number][], material: THREE.Material, z: number, depth = 0.1) => {
        const shape = new THREE.Shape();
        shape.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
        shape.closePath();
        const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 4, steps: 1, bevelSize: 0.03, bevelThickness: 0.03 });
        return add(geometry, material, [0, 0, z]);
      };

      const hulk = s.preset.id === "HULKBUSTER";
      const mult = hulk ? 2.4 : 1;
      group.scale.setScalar(mult);
      group.position.y = hulk ? -0.55 : -0.32;

      // Halo ring and floor
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.014, 10, 140),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.5 })
      );
      halo.position.set(0, 0.05, -0.55);
      halo.scale.y = 1.2;
      stage.add(halo);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.2, 80),
        new THREE.MeshBasicMaterial({ color: "#07111b", transparent: true, opacity: 0.35 })
      );
      floor.position.set(0, -1.42, -0.16);
      floor.rotation.x = -Math.PI / 2;
      stage.add(floor);

      // Torso frame
      capsule(0.22, 0.75, dark, [0, 0.55, 0]);
      add(new THREE.CylinderGeometry(0.26, 0.22, 0.2, 32), edge, [0, 0.14, 0]);
      plateShape(
        [[-0.34, 1.2], [-0.29, 1.34], [-0.2, 1.42], [0.2, 1.42], [0.29, 1.34], [0.34, 1.2], [0.29, 0.88], [0.19, 0.75], [-0.19, 0.75], [-0.29, 0.88]],
        shell,
        0.1,
        0.18
      );
      plateShape(
        [[-0.29, 1.24], [-0.2, 1.35], [0.2, 1.35], [0.29, 1.24], [0.25, 0.92], [0, 0.82], [-0.25, 0.92]],
        backShell,
        -0.32,
        0.1
      );
      plateShape([[-0.2, 0.82], [0.2, 0.82], [0.17, 0.56], [-0.17, 0.56]], edge, -0.29, 0.06);
      add(new THREE.BoxGeometry(0.28, 0.46, 0.16), dark, [0, 1.04, -0.36]);
      for (let i = 0; i < 4; i++) {
        add(new THREE.BoxGeometry(0.24 - i * 0.02, 0.04, 0.03), plate, [0, 1.16 - i * 0.09, -0.44]);
      }
      plateShape([[-0.22, 0.76], [0.22, 0.76], [0.2, 0.5], [-0.2, 0.5]], plate, 0.13, 0.1);
      plateShape([[-0.18, 0.52], [0.18, 0.52], [0.22, 0.26], [0.16, 0.1], [-0.16, 0.1], [-0.22, 0.26]], shell, 0.11, 0.14);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(0.32 - i * 0.03, 0.042, 0.24), edge, [0, 0.46 - i * 0.085, 0.2]);
      }
      plateShape(
        [[-0.32, 0.24], [-0.22, 0.34], [0, 0.26], [0.22, 0.34], [0.32, 0.24], [0.26, 0.06], [0, -0.06], [-0.26, 0.06]],
        plate,
        0.12,
        0.1
      );

      // Chest plates and arc reactor
      plateShape([[-0.32, 1.28], [-0.14, 1.36], [-0.15, 1.1], [-0.26, 0.98], [-0.38, 1.12]], plate, 0.28, 0.06);
      plateShape([[0.32, 1.28], [0.14, 1.36], [0.15, 1.1], [0.26, 0.98], [0.38, 1.12]], plate, 0.28, 0.06);
      if (s.reactor) {
        const reactorShape = new THREE.Shape();
        reactorShape.moveTo(-0.15, 0.13);
        reactorShape.lineTo(0.15, 0.13);
        reactorShape.lineTo(0, -0.13);
        reactorShape.closePath();
        add(
          new THREE.ExtrudeGeometry(reactorShape, { depth: 0.03, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.012, bevelThickness: 0.012 }),
          glow,
          [0, 0.94, 0.3]
        );
        const coreShape = new THREE.Shape();
        coreShape.moveTo(-0.1, 0.085);
        coreShape.lineTo(0.1, 0.085);
        coreShape.lineTo(0, -0.09);
        coreShape.closePath();
        add(
          new THREE.ExtrudeGeometry(coreShape, { depth: 0.05, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.01, bevelThickness: 0.01 }),
          reactor,
          [0, 0.94, 0.34]
        );
        const reactorLight = new THREE.PointLight(energyC, 2, 1.6);
        reactorLight.position.set(0, 1, 0.65);
        group.add(reactorLight);
      }

      // Helmet
      sphere(0.24, shell, [0, 1.62, 0.02], [0.92, 1.15, 0.86]);
      plateShape(
        [[-0.21, 1.74], [-0.18, 1.82], [0.18, 1.82], [0.21, 1.74], [0.18, 1.52], [0.11, 1.42], [-0.11, 1.42], [-0.18, 1.52]],
        plate,
        0.22,
        0.14
      );
      plateShape(
        [[-0.19, 1.8], [-0.14, 1.87], [0.14, 1.87], [0.19, 1.8], [0.14, 1.72], [-0.14, 1.72]],
        shell,
        0.18,
        0.1
      );
      plateShape([[-0.16, 1.7], [-0.05, 1.68], [-0.07, 1.65], [-0.165, 1.66]], reactor, 0.36, 0.02);
      plateShape([[0.16, 1.7], [0.05, 1.68], [0.07, 1.65], [0.165, 1.66]], reactor, 0.36, 0.02);
      plateShape([[-0.058, 1.63], [0.058, 1.63], [0.038, 1.5], [0, 1.47], [-0.038, 1.5]], shell, 0.37, 0.04);
      plateShape([[-0.11, 1.49], [0.11, 1.49], [0.08, 1.45], [-0.08, 1.45]], edge, 0.33, 0.05);
      for (const side of [-1, 1]) {
        sphere(0.095, plate, [side * 0.225, 1.61, 0], [0.6, 1.2, 0.8]);
        add(new THREE.CylinderGeometry(0.21, 0.22, 0.12, 32), edge, [side * 0.22, 1.59, -0.02], [0, 0, Math.PI / 2]);
      }

      // Arms and legs
      for (const side of [-1, 1]) {
        sphere(0.21, shell, [side * 0.44, 1.22, 0], [1.3, 1, 1.1]);
        plateShape(
          [[side * 0.3, 1.34], [side * 0.46, 1.44], [side * 0.62, 1.32], [side * 0.58, 1.16], [side * 0.4, 1.12]],
          plate,
          0.2,
          0.1
        );
        capsule(0.105, 0.3, dark, [side * 0.54, 0.95, 0], [0, 0, side * -0.12]);
        plateShape(
          [[side * 0.46, 1.1], [side * 0.58, 1.13], [side * 0.63, 0.88], [side * 0.54, 0.76], [side * 0.46, 0.82]],
          shell,
          0.18,
          0.09
        );
        sphere(0.115, edge, [side * 0.57, 0.72, 0.02], [1.1, 0.9, 1]);
        sphere(0.13, plate, [side * 0.57, 0.72, 0.02], [1.05, 0.75, 0.9]);
        capsule(0.1, 0.3, dark, [side * 0.6, 0.5, 0.02], [0, 0, side * -0.03]);
        plateShape(
          [[side * 0.48, 0.64], [side * 0.66, 0.64], [side * 0.69, 0.4], [side * 0.61, 0.33], [side * 0.47, 0.4]],
          plate,
          0.19,
          0.11
        );
        sphere(0.115, shell, [side * 0.6, 0.3, 0.04], [1.1, 0.85, 0.85]);
        add(new THREE.BoxGeometry(0.17, 0.07, 0.21), edge, [side * 0.6, 0.25, 0.04]);

        capsule(0.12, 0.28, dark, [side * 0.15, -0.06, 0]);
        plateShape(
          [[side * 0.07, 0.14], [side * 0.23, 0.15], [side * 0.27, -0.12], [side * 0.19, -0.28], [side * 0.07, -0.21]],
          shell,
          0.11,
          0.11
        );
        plateShape(
          [[side * 0.08, -0.2], [side * 0.19, -0.22], [side * 0.23, -0.33], [side * 0.14, -0.39], [side * 0.07, -0.33]],
          plate,
          0.16,
          0.09
        );
        capsule(0.115, 0.28, dark, [side * 0.15, -0.46, -0.02]);
        plateShape(
          [[side * 0.08, -0.36], [side * 0.22, -0.38], [side * 0.23, -0.63], [side * 0.17, -0.75], [side * 0.07, -0.71]],
          shell,
          0.13,
          0.13
        );
        plateShape(
          [[side * 0.095, -0.42], [side * 0.195, -0.43], [side * 0.2, -0.65], [side * 0.1, -0.69]],
          plate,
          0.27,
          0.05
        );
        add(new THREE.BoxGeometry(0.24, 0.13, 0.34), dark, [side * 0.15, -0.84, 0.06]);
        add(new THREE.BoxGeometry(0.23, 0.04, 0.33), plate, [side * 0.15, -0.77, 0.09]);

        if (s.thrusters) {
          add(new THREE.CylinderGeometry(0.08, 0.06, 0.18, 20), dark, [side * 0.15, -1.06, 0.03], [Math.PI / 2, 0, 0]);
          add(new THREE.RingGeometry(0.05, 0.085, 20), reactor, [side * 0.15, -1.06, 0.21], [Math.PI / 2, 0, 0]);
        }
      }
    },
    [colors]
  );

  // Set up Three.js scene once
  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07111b");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, element.clientWidth / Math.max(1, element.clientHeight), 0.1, 100);
    camera.position.set(0.7, 0.15, 7);
    camera.lookAt(0, 0.15, 0);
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
    scene.environmentIntensity = 0.25;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.AmbientLight(0xffffff, 0.4));
    const key = new THREE.DirectionalLight(0xffe2b0, 3.5);
    key.position.set(4, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x65dfff, 1.8);
    fill.position.set(-5, 1, 3);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x2869c5, 2.8);
    rim.position.set(-3, 4, -5);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);
    groupRef.current = group;

    const stage = new THREE.Group();
    scene.add(stage);
    stageRef.current = stage;

    // Initial build
    buildArmor(state);

    // Interaction
    let down = false;
    let lastX = 0;
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown") {
        down = true;
        lastX = event.clientX;
        renderer.domElement.setPointerCapture(event.pointerId);
      } else if (event.type === "pointermove" && down) {
        if (groupRef.current) groupRef.current.rotation.y += (event.clientX - lastX) * 0.008;
        lastX = event.clientX;
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);

    // Animation loop
    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    // Resize
    const resize = () => {
      if (!element.clientWidth || !cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = element.clientWidth / Math.max(1, element.clientHeight);
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(element.clientWidth, element.clientHeight);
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
  }, []);

  // Rebuild armor when state changes
  useEffect(() => {
    buildArmor(state);
  }, [state, buildArmor]);

  const applyPreset = (preset: ArmorPreset) => {
    setState({ ...state, preset, shell: preset.shell, plate: preset.plate, dark: preset.dark, energy: preset.energy });
  };

  const randomize = () => {
    setGenerating(true);
    const preset = PRESETS[Math.floor(Math.random() * PRESETS.length)];
    const jitter = (c: string) => {
      const color = new THREE.Color(c);
      color.offsetHSL((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.1);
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

      // Temporarily point refs at export scene for buildArmor
      const savedScene = sceneRef.current;
      const savedGroup = groupRef.current;
      const savedStage = stageRef.current;
      sceneRef.current = exportScene;
      groupRef.current = exportGroup;
      stageRef.current = exportStage;

      buildArmor(state);

      // Restore refs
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
        <div className="armor-mark">
          {state.preset.name}
        </div>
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
