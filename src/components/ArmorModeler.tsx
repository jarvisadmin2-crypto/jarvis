import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { Save, RefreshCw, Download, Play } from "lucide-react";

type ArmorPreset = {
  id: string;
  name: string;
  era: string;
  shell: string;
  plate: string;
  dark: string;
  energy: string;
  scale: number;
  hulkbuster: boolean;
  stealth: boolean;
  nanotech: boolean;
};

const PRESETS: ArmorPreset[] = [
  {
    id: "MK-III",
    name: "MK-III · CLASSIC RED & GOLD",
    era: "2008 · MOVIE",
    shell: "#b52e3d",
    plate: "#dfaa56",
    dark: "#0f1720",
    energy: "#22d3ee",
    scale: 1,
    hulkbuster: false,
    stealth: false,
    nanotech: false,
  },
  {
    id: "HULKBUSTER",
    name: "MK-XLIV · HULKBUSTER",
    era: "2015 · MOVIE",
    shell: "#c41e3a",
    plate: "#f5c542",
    dark: "#111827",
    energy: "#38bdf8",
    scale: 1.85,
    hulkbuster: true,
    stealth: false,
    nanotech: false,
  },
  {
    id: "WAR-MACHINE",
    name: "WAR MACHINE · MK-II",
    era: "2010 · MOVIE",
    shell: "#1e3a8a",
    plate: "#b91c1c",
    dark: "#0f172a",
    energy: "#fbbf24",
    scale: 1,
    hulkbuster: false,
    stealth: false,
    nanotech: false,
  },
  {
    id: "STEALTH",
    name: "STEALTH SUIT · MK-42",
    era: "2013 · MOVIE",
    shell: "#0f172a",
    plate: "#334155",
    dark: "#020617",
    energy: "#22d3ee",
    scale: 1,
    hulkbuster: false,
    stealth: true,
    nanotech: false,
  },
  {
    id: "NANOTECH",
    name: "MK-LXXXV · NANOTECH",
    era: "2019 · MOVIE",
    shell: "#b52e3d",
    plate: "#fbbf24",
    dark: "#0f1720",
    energy: "#38bdf8",
    scale: 1,
    hulkbuster: false,
    stealth: false,
    nanotech: true,
  },
  {
    id: "DRAGON",
    name: "DRAGON SLAYER · COMICS",
    era: "1990 · COMICS",
    shell: "#7f1d1d",
    plate: "#b45309",
    dark: "#020617",
    energy: "#f59e0b",
    scale: 1,
    hulkbuster: false,
    stealth: false,
    nanotech: false,
  },
];

type BuildState = {
  preset: ArmorPreset;
  shell: string;
  plate: string;
  dark: string;
  energy: string;
  scale: number;
  weathering: number;
  detail: number;
  showReactor: boolean;
  showThrusters: boolean;
  showPanelLines: boolean;
};

const DEFAULT_STATE: BuildState = {
  preset: PRESETS[0],
  shell: PRESETS[0].shell,
  plate: PRESETS[0].plate,
  dark: PRESETS[0].dark,
  energy: PRESETS[0].energy,
  scale: PRESETS[0].scale,
  weathering: 0.15,
  detail: 1,
  showReactor: true,
  showThrusters: true,
  showPanelLines: true,
};

export default function ArmorModeler() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<BuildState>(DEFAULT_STATE);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  const colors = useMemo(
    () => [state.shell, state.plate, state.dark, state.energy],
    [state.shell, state.plate, state.dark, state.energy]
  );

  const buildArmor = useCallback(
    (scene: THREE.Scene, group: THREE.Group, stage: THREE.Group, s: BuildState) => {
      const [shellC, plateC, darkC, energyC] = colors;
      const shell = new THREE.MeshPhysicalMaterial({
        color: shellC,
        metalness: 0.45,
        roughness: 0.3,
        clearcoat: 0.6,
        clearcoatRoughness: 0.25,
      });
      const backShell = shell.clone();
      backShell.side = THREE.DoubleSide;
      const gold = new THREE.MeshPhysicalMaterial({
        color: plateC,
        metalness: 0.5,
        roughness: 0.28,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
      });
      const dark = new THREE.MeshStandardMaterial({ color: darkC, metalness: 0.7, roughness: 0.35 });
      const edge = new THREE.MeshStandardMaterial({ color: "#4a1a20", metalness: 0.75, roughness: 0.3 });
      const reactor = new THREE.MeshBasicMaterial({ color: energyC });
      const glow = new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.35, side: THREE.DoubleSide });

      const add = (
        geometry: THREE.BufferGeometry,
        material: THREE.Material,
        position: [number, number, number],
        rotation?: [number, number, number],
        scale?: [number, number, number]
      ) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...position);
        if (rotation) mesh.rotation.set(...rotation);
        if (scale) mesh.scale.set(...scale);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      };
      const sphere = (
        radius: number,
        material: THREE.Material,
        position: [number, number, number],
        scale: [number, number, number] = [1, 1, 1]
      ) => {
        const mesh = add(new THREE.SphereGeometry(radius, 32, 24), material, position);
        mesh.scale.set(...scale);
        return mesh;
      };
      const capsule = (
        radius: number,
        length: number,
        material: THREE.Material,
        position: [number, number, number],
        rotation: [number, number, number] = [0, 0, 0]
      ) => add(new THREE.CapsuleGeometry(radius, length, 6, 16), material, position, rotation);
      const plate = (
        points: [number, number][],
        material: THREE.Material,
        z: number,
        depth = 0.08
      ) => {
        const shape = new THREE.Shape();
        shape.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
        shape.closePath();
        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth,
          bevelEnabled: true,
          bevelSegments: 3,
          steps: 1,
          bevelSize: 0.025,
          bevelThickness: 0.025,
        });
        return add(geometry, material, [0, 0, z]);
      };

      const hulk = s.hulkbuster;
      const mult = hulk ? 2.2 : 1;
      const baseScale = s.scale * mult;

      group.scale.setScalar(baseScale);
      group.position.y = hulk ? -0.45 : -0.28;

      // Halo ring and floor
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.68, 0.012, 8, 120),
        new THREE.MeshBasicMaterial({ color: energyC, transparent: true, opacity: 0.45 })
      );
      halo.position.set(0, 0.05, -0.52);
      halo.scale.y = 1.16;
      stage.add(halo);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.15, 64),
        new THREE.MeshBasicMaterial({ color: "#07111b", transparent: true, opacity: 0.34 })
      );
      floor.position.set(0, -1.36, -0.14);
      floor.rotation.x = -Math.PI / 2;
      stage.add(floor);

      // Inner frame and torso
      capsule(0.2, 0.7, dark, [0, 0.53, 0]);
      add(new THREE.CylinderGeometry(0.24, 0.2, 0.18, 32), edge, [0, 0.12, 0]);
      plate(
        [[-0.31, 1.14], [-0.27, 1.28], [-0.18, 1.35], [0.18, 1.35], [0.27, 1.28], [0.31, 1.14], [0.27, 0.84], [0.17, 0.71], [-0.17, 0.71], [-0.27, 0.84]],
        shell,
        0.08,
        0.16
      );
      plate(
        [[-0.27, 1.18], [-0.18, 1.29], [0.18, 1.29], [0.27, 1.18], [0.23, 0.87], [0, 0.77], [-0.23, 0.87]],
        backShell,
        -0.3,
        0.08
      );
      plate([[-0.18, 0.78], [0.18, 0.78], [0.15, 0.53], [-0.15, 0.53]], edge, -0.27, 0.05);
      add(new THREE.BoxGeometry(0.25, 0.42, 0.14), dark, [0, 0.99, -0.34]);
      for (let i = 0; i < 4; i++) {
        add(new THREE.BoxGeometry(0.22 - i * 0.02, 0.035, 0.025), gold, [0, 1.12 - i * 0.08, -0.42]);
      }
      plate([[-0.2, 0.73], [0.2, 0.73], [0.18, 0.48], [-0.18, 0.48]], gold, 0.12, 0.09);
      plate([[-0.16, 0.49], [0.16, 0.49], [0.2, 0.24], [0.14, 0.1], [-0.14, 0.1], [-0.2, 0.24]], shell, 0.1, 0.12);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(0.29 - i * 0.025, 0.038, 0.22), edge, [0, 0.43 - i * 0.075, 0.19]);
      }
      plate(
        [[-0.29, 0.22], [-0.2, 0.31], [0, 0.24], [0.2, 0.31], [0.29, 0.22], [0.23, 0.05], [0, -0.05], [-0.23, 0.05]],
        gold,
        0.11,
        0.09
      );

      // Chest plates and arc reactor
      plate([[-0.29, 1.22], [-0.13, 1.3], [-0.14, 1.06], [-0.23, 0.95], [-0.34, 1.08]], gold, 0.25, 0.055);
      plate([[0.29, 1.22], [0.13, 1.3], [0.14, 1.06], [0.23, 0.95], [0.34, 1.08]], gold, 0.25, 0.055);
      if (s.showReactor) {
        const reactorShape = new THREE.Shape();
        reactorShape.moveTo(-0.135, 0.12);
        reactorShape.lineTo(0.135, 0.12);
        reactorShape.lineTo(0, -0.12);
        reactorShape.closePath();
        add(
          new THREE.ExtrudeGeometry(reactorShape, { depth: 0.025, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.01, bevelThickness: 0.01 }),
          glow,
          [0, 0.91, 0.275]
        );
        const coreShape = new THREE.Shape();
        coreShape.moveTo(-0.09, 0.075);
        coreShape.lineTo(0.09, 0.075);
        coreShape.lineTo(0, -0.08);
        coreShape.closePath();
        add(
          new THREE.ExtrudeGeometry(coreShape, { depth: 0.04, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.008, bevelThickness: 0.008 }),
          reactor,
          [0, 0.91, 0.31]
        );
        const reactorLight = new THREE.PointLight(energyC, 1.5, 1.4);
        reactorLight.position.set(0, 1, 0.6);
        group.add(reactorLight);
      }

      // Helmet
      sphere(0.225, shell, [0, 1.56, 0.015], [0.91, 1.12, 0.84]);
      plate(
        [[-0.19, 1.68], [-0.16, 1.76], [0.16, 1.76], [0.19, 1.68], [0.16, 1.48], [0.1, 1.38], [-0.1, 1.38], [-0.16, 1.48]],
        gold,
        0.2,
        0.12
      );
      plate(
        [[-0.17, 1.74], [-0.13, 1.81], [0.13, 1.81], [0.17, 1.74], [0.13, 1.68], [-0.13, 1.68]],
        shell,
        0.16,
        0.08
      );
      plate([[-0.145, 1.64], [-0.045, 1.62], [-0.065, 1.59], [-0.15, 1.6]], reactor, 0.34, 0.018);
      plate([[0.145, 1.64], [0.045, 1.62], [0.065, 1.59], [0.15, 1.6]], reactor, 0.34, 0.018);
      plate([[-0.052, 1.57], [0.052, 1.57], [0.034, 1.45], [0, 1.42], [-0.034, 1.45]], shell, 0.35, 0.035);
      plate([[-0.1, 1.43], [0.1, 1.43], [0.07, 1.39], [-0.07, 1.39]], edge, 0.31, 0.04);
      for (const side of [-1, 1]) {
        sphere(0.085, gold, [side * 0.205, 1.55, 0], [0.55, 1.15, 0.75]);
        add(new THREE.CylinderGeometry(0.19, 0.2, 0.1, 32), edge, [side * 0.2, 1.53, -0.01], [0, 0, Math.PI / 2]);
      }

      // Arms and legs (both sides)
      for (const side of [-1, 1]) {
        // Shoulders
        sphere(0.19, shell, [side * 0.4, 1.17, 0], [1.25, 0.95, 1.05]);
        plate(
          [[side * 0.28, 1.28], [side * 0.43, 1.38], [side * 0.57, 1.27], [side * 0.53, 1.12], [side * 0.38, 1.08]],
          gold,
          0.18,
          0.09
        );
        capsule(0.095, 0.27, dark, [side * 0.49, 0.91, 0], [0, 0, side * -0.1]);
        plate(
          [[side * 0.42, 1.05], [side * 0.53, 1.08], [side * 0.58, 0.84], [side * 0.49, 0.73], [side * 0.42, 0.79]],
          shell,
          0.16,
          0.08
        );
        sphere(0.105, edge, [side * 0.52, 0.69, 0.015], [1, 0.85, 0.95]);
        sphere(0.12, gold, [side * 0.52, 0.69, 0.015], [0.96, 0.7, 0.86]);
        capsule(0.09, 0.28, dark, [side * 0.54, 0.48, 0.015], [0, 0, side * -0.025]);
        plate(
          [[side * 0.44, 0.61], [side * 0.61, 0.61], [side * 0.63, 0.39], [side * 0.56, 0.32], [side * 0.43, 0.38]],
          gold,
          0.17,
          0.1
        );
        sphere(0.105, shell, [side * 0.55, 0.29, 0.04], [1, 0.82, 0.8]);
        add(new THREE.BoxGeometry(0.15, 0.06, 0.19), edge, [side * 0.55, 0.24, 0.04]);

        // Legs
        capsule(0.11, 0.25, dark, [side * 0.14, -0.08, 0]);
        plate(
          [[side * 0.06, 0.12], [side * 0.21, 0.13], [side * 0.25, -0.13], [side * 0.17, -0.29], [side * 0.06, -0.22]],
          shell,
          0.1,
          0.1
        );
        plate(
          [[side * 0.07, -0.21], [side * 0.17, -0.23], [side * 0.21, -0.34], [side * 0.13, -0.4], [side * 0.06, -0.34]],
          gold,
          0.15,
          0.08
        );
        capsule(0.105, 0.26, dark, [side * 0.14, -0.48, -0.015]);
        plate(
          [[side * 0.07, -0.37], [side * 0.2, -0.39], [side * 0.21, -0.64], [side * 0.16, -0.76], [side * 0.06, -0.72]],
          shell,
          0.12,
          0.12
        );
        plate(
          [[side * 0.085, -0.4], [side * 0.175, -0.41], [side * 0.18, -0.64], [side * 0.09, -0.68]],
          gold,
          0.25,
          0.04
        );
        add(new THREE.BoxGeometry(0.22, 0.12, 0.32), dark, [side * 0.14, -0.81, 0.05]);
        add(new THREE.BoxGeometry(0.21, 0.035, 0.31), gold, [side * 0.14, -0.745, 0.08]);

        if (s.showThrusters) {
          // Boot thrusters
          add(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 16), dark, [side * 0.14, -1.02, 0.02], [Math.PI / 2, 0, 0]);
          add(new THREE.RingGeometry(0.045, 0.075, 16), reactor, [side * 0.14, -1.02, 0.18], [Math.PI / 2, 0, 0]);
        }
      }
    },
    [colors]
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07111b");
    const camera = new THREE.PerspectiveCamera(36, element.clientWidth / Math.max(1, element.clientHeight), 0.1, 100);
    camera.position.set(0.65, 0.1, 6.5);
    camera.lookAt(0, 0.12, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room).texture;
    scene.environmentIntensity = 0.18;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.HemisphereLight(0x9adfff, 0x20101a, 1.4));
    const key = new THREE.DirectionalLight(0xffe2b0, 3);
    key.position.set(3, 5, 5);
    key.castShadow = true;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x65dfff, 1.5);
    fill.position.set(-4, 1, 3);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x2869c5, 2.4);
    rim.position.set(-3, 3, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);
    const stage = new THREE.Group();
    scene.add(stage);

    buildArmor(scene, group, stage, state);

    let down = false;
    let lastX = 0;
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown") {
        down = true;
        lastX = event.clientX;
        renderer.domElement.setPointerCapture(event.pointerId);
      } else if (event.type === "pointermove" && down) {
        group.rotation.y += (event.clientX - lastX) * 0.009;
        lastX = event.clientX;
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    const resize = () => {
      if (!element.clientWidth) return;
      camera.aspect = element.clientWidth / Math.max(1, element.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(element.clientWidth, element.clientHeight);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", pointer);
      renderer.domElement.removeEventListener("pointermove", pointer);
      renderer.domElement.removeEventListener("pointerup", pointer);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => materials.add(material));
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      scene.environment?.dispose();
      element.removeChild(renderer.domElement);
    };
  }, [state, buildArmor]);

  const applyPreset = (preset: ArmorPreset) => {
    setState({
      preset,
      shell: preset.shell,
      plate: preset.plate,
      dark: preset.dark,
      energy: preset.energy,
      scale: preset.scale,
      weathering: 0.15,
      detail: 1,
      showReactor: true,
      showThrusters: true,
      showPanelLines: true,
    });
  };

  const randomize = () => {
    setGenerating(true);
    const preset = PRESETS[Math.floor(Math.random() * PRESETS.length)];
    const jitter = (c: string) => {
      const color = new THREE.Color(c);
      color.offsetHSL((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.1);
      return `#${color.getHexString()}`;
    };
    setTimeout(() => {
      setState({
        preset,
        shell: jitter(preset.shell),
        plate: jitter(preset.plate),
        dark: jitter(preset.dark),
        energy: jitter(preset.energy),
        scale: preset.scale * (0.9 + Math.random() * 0.2),
        weathering: Math.random() * 0.4,
        detail: 0.7 + Math.random() * 0.6,
        showReactor: Math.random() > 0.1,
        showThrusters: Math.random() > 0.1,
        showPanelLines: Math.random() > 0.15,
      });
      setGenerating(false);
    }, 400);
  };

  const exportGLB = async () => {
    setExporting(true);
    try {
      const element = host.current;
      if (!element) return;
      // Rebuild a clean scene for export
      const exportScene = new THREE.Scene();
      const exportGroup = new THREE.Group();
      const exportStage = new THREE.Group();
      exportScene.add(exportGroup);
      exportScene.add(exportStage);
      buildArmor(exportScene, exportGroup, exportStage, state);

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
      setTimeout(() => setExported(false), 1800);
    } catch {
      // export failed silently
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="armor-modeler">
      <div className="armor-viewport">
        <div ref={host} />
        <div className="armor-mark">
          {state.preset.name} <span>· {state.preset.era}</span>
        </div>
        <div className="armor-drag">DRAG TO ROTATE</div>
        <div className="armor-toolbar">
          <button className="toolbar-btn" onClick={randomize} disabled={generating} title="Generate variant">
            {generating ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
            <span>GENERATE</span>
          </button>
          <button className="toolbar-btn" onClick={exportGLB} disabled={exporting} title="Export GLB">
            {exporting ? <Save size={14} className="spin" /> : <Download size={14} />}
            <span>EXPORT GLB</span>
          </button>
          {exported && <span className="exported">EXPORTED</span>}
        </div>
      </div>

      <div className="armor-controls">
        <div className="control-group">
          <div className="control-label">ARMOUR PRESETS</div>
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                className={`preset-btn ${state.preset.id === p.id ? "active" : ""}`}
                onClick={() => applyPreset(p)}
                title={p.name}
              >
                <div className="preset-swatch" style={{ background: p.shell }} />
                <div className="preset-swatch" style={{ background: p.plate }} />
                <div className="preset-info">
                  <div className="preset-name">{p.name}</div>
                  <div className="preset-era">{p.era}</div>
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
                checked={state.showReactor}
                onChange={(e) => setState({ ...state, showReactor: e.target.checked })}
              />
              ARC REACTOR
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={state.showThrusters}
                onChange={(e) => setState({ ...state, showThrusters: e.target.checked })}
              />
              THRUSTERS
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={state.showPanelLines}
                onChange={(e) => setState({ ...state, showPanelLines: e.target.checked })}
              />
              PANEL LINES
            </label>
          </div>
        </div>

        <div className="control-group">
          <div className="control-label">SCALE <span>SUIT SIZE</span></div>
          <div className="slider-row">
            <input
              type="range"
              min="0.6"
              max="2.4"
              step="0.1"
              value={state.scale}
              onChange={(e) => setState({ ...state, scale: parseFloat(e.target.value) })}
            />
            <span className="slider-val">{state.scale.toFixed(1)}×</span>
          </div>
        </div>

        <div className="control-group">
          <div className="control-label">WEATHERING <span>BATTLE DAMAGE</span></div>
          <div className="slider-row">
            <input
              type="range"
              min="0"
              max="0.6"
              step="0.05"
              value={state.weathering}
              onChange={(e) => setState({ ...state, weathering: parseFloat(e.target.value) })}
            />
            <span className="slider-val">{Math.round(state.weathering * 100)}%</span>
          </div>
        </div>

        <div className="control-footer">
          <button className="save-build" onClick={() => localStorage.setItem("jarvis-armor-build", JSON.stringify(state))}>
            SAVE BUILD
          </button>
          <button className="save-build secondary" onClick={() => applyPreset(PRESETS[0])}>
            RESET TO MK-III
          </button>
        </div>
      </div>
    </div>
  );
}
