import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { Download, FileUp, RotateCcw, Sparkles } from "lucide-react";
import "@/modly3d.css";

export default function ArmorModeler() {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelRef = useRef<THREE.Group | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [modelName, setModelName] = useState("");
  const [status, setStatus] = useState("Import a 3D model to begin");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const fitModel = useCallback(() => {
    const model = modelRef.current;
    const camera = cameraRef.current;
    if (!model || !camera) return;
    const bounds = new THREE.Box3().setFromObject(model);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z, 0.001);
    model.position.sub(center);
    model.position.y += size.y / 2;
    camera.position.set(longest * 1.1, longest * 0.65, longest * 2.6);
    camera.near = longest / 1000;
    camera.far = longest * 100;
    camera.lookAt(0, size.y / 2, 0);
    camera.updateProjectionMatrix();
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#091521");
    const camera = new THREE.PerspectiveCamera(42, element.clientWidth / Math.max(element.clientHeight, 1), 0.01, 1000);
    camera.position.set(0, 1.5, 4);
    camera.lookAt(0, 0.8, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    element.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xc7e8ff, 0x182535, 2.1));
    const key = new THREE.DirectionalLight(0xffefd8, 3);
    key.position.set(4, 6, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x58c7eb, 1.6);
    fill.position.set(-4, 2, -3);
    scene.add(fill);
    const grid = new THREE.GridHelper(12, 24, 0x286079, 0x183549);
    grid.position.y = -0.01;
    scene.add(grid);
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    modelRef.current = modelGroup;

    let frame = 0;
    let down = false;
    let lastX = 0;
    let lastY = 0;
    const pointerDown = (event: PointerEvent) => {
      down = true;
      lastX = event.clientX;
      lastY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const pointerMove = (event: PointerEvent) => {
      if (!down) return;
      modelGroup.rotation.y += (event.clientX - lastX) * 0.008;
      modelGroup.rotation.x = THREE.MathUtils.clamp(modelGroup.rotation.x + (event.clientY - lastY) * 0.005, -0.8, 0.8);
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const pointerUp = () => { down = false; };
    const resize = () => {
      if (!element.clientWidth) return;
      camera.aspect = element.clientWidth / Math.max(element.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(element.clientWidth, element.clientHeight);
    };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointermove", pointerMove);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    const render = () => {
      frame = requestAnimationFrame(render);
      renderer.render(scene, camera);
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointermove", pointerMove);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      element.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      modelRef.current = null;
    };
  }, []);

  useEffect(() => {
    const modelGroup = modelRef.current;
    if (!modelGroup || !file) return;
    setError("");
    setStatus("Loading model…");
    let cancelled = false;
    while (modelGroup.children.length) {
      const child = modelGroup.children[0];
      modelGroup.remove(child);
      child.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
    }
    const url = URL.createObjectURL(file);
    const extension = file.name.split(".").pop()?.toLowerCase();
    const loaded = (model: THREE.Group) => {
      if (cancelled) return;
      modelGroup.add(model);
      fitModel();
      setModelName(file.name);
      setStatus("Model ready · drag to orbit");
    };
    if (extension === "obj") {
      new OBJLoader().load(url, loaded, undefined, () => {
        if (!cancelled) setError("Could not read this OBJ file.");
      });
    } else {
      new GLTFLoader().load(url, ({ scene }) => loaded(scene), undefined, () => {
        if (!cancelled) setError("Could not read this GLB file. Try another export.");
      });
    }
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file, fitModel]);

  const handleFile = (picked?: File) => {
    if (!picked) return;
    const extension = picked.name.split(".").pop()?.toLowerCase();
    if (!extension || !["glb", "obj"].includes(extension)) {
      setError("Choose a .glb or .obj model.");
      return;
    }
    setError("");
    setFile(picked);
  };

  const resetModel = () => {
    const model = modelRef.current;
    if (model) {
      while (model.children.length) {
        const child = model.children[0];
        model.remove(child);
        child.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material) => material.dispose());
          }
        });
      }
      model.rotation.set(0, 0, 0);
    }
    setFile(null);
    setModelName("");
    setStatus("Import a 3D model to begin");
    setError("");
  };

  const exportModel = async () => {
    if (!modelRef.current?.children.length) return;
    try {
      const exporter = new GLTFExporter();
      const result = await exporter.parseAsync(modelRef.current, { binary: true });
      const blob = new Blob([result as ArrayBuffer], { type: "model/gltf-binary" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${modelName.replace(/\.[^.]+$/, "") || "modly-model"}.glb`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("This model could not be exported as GLB.");
    }
  };

  return (
    <section className="modly-shell" aria-label="Modly 3D workspace">
      <header className="modly-header">
        <div><span className="modly-eyebrow">MODLY · 3D WORKSPACE</span><h2>Model studio</h2></div>
        <div className="modly-actions">
          <button onClick={() => inputRef.current?.click()}><FileUp size={15}/> IMPORT MODEL</button>
          <button onClick={() => void exportModel()} disabled={!file}><Download size={15}/> EXPORT GLB</button>
          <button onClick={resetModel} disabled={!file} aria-label="Reset model"><RotateCcw size={15}/></button>
        </div>
        <input ref={inputRef} className="modly-file-input" type="file" accept=".glb,.obj,model/gltf-binary" onChange={(event) => handleFile(event.target.files?.[0])}/>
      </header>
      <div className={`modly-viewer ${dragging ? "is-dragging" : ""}`} ref={host}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); handleFile(event.dataTransfer.files[0]); }}>
        {!file && <div className="modly-empty"><div className="modly-empty-icon"><FileUp size={24}/></div><strong>Bring a model into the studio</strong><span>Drop a GLB or OBJ here, or import a file.</span><button onClick={() => inputRef.current?.click()}>CHOOSE 3D MODEL</button></div>}
        {file && <div className="modly-model-label">{modelName || file.name}</div>}
        <div className="modly-status">{status}</div>
        {error && <div className="modly-error">{error}</div>}
      </div>
      <footer className="modly-footer"><span><Sparkles size={14}/> Modly’s responsive 3D viewer and file tools</span><span>AI image-to-3D needs Modly’s separate Python/GPU backend, which is not bundled with this web app.</span></footer>
    </section>
  );
}
