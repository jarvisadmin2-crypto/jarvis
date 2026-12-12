import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

type Props = { armor?: boolean; mark?: string };
const generatorUrl = "https://huggingface.co/spaces/tencent/Hunyuan3D-2";

export default function ModelViewer({ armor = false, mark = "MK-III" }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [labOpen, setLabOpen] = useState(false);
  const [uploadedModel, setUploadedModel] = useState<File | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const modelUrl = uploadedModel ? URL.createObjectURL(uploadedModel) : null;
    let cancelled = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#050c16");
    const camera = new THREE.PerspectiveCamera(34, element.clientWidth / Math.max(1, element.clientHeight), .1, 100);
    camera.position.set(armor ? .65 : 0, armor ? .1 : 0, armor ? 6.5 : 5.6);
    camera.lookAt(0, armor ? .12 : 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    element.appendChild(renderer.domElement);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room).texture;
    scene.environmentIntensity = .42;
    pmrem.dispose();
    room.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });

    scene.add(new THREE.HemisphereLight(0x9adfff, 0x20101a, 1.35));
    const key = new THREE.DirectionalLight(0xffe2b0, 2.8);
    key.position.set(3, 5, 5);
    key.castShadow = true;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x65dfff, 1.35);
    fill.position.set(-4, 1, 3);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x2869c5, 2.1);
    rim.position.set(-3, 3, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);
    const stage = new THREE.Group();
    scene.add(stage);
    const colors = mark.includes("SUPERIOR")
      ? ["#b8c5d0", "#edf0e9", "#14202c"]
      : mark.includes("DRAGON")
        ? ["#283a4e", "#bd7544", "#111d2b"]
        : mark.includes("CAVE")
          ? ["#7b3034", "#b68855", "#202632"]
          : ["#ad142d", "#d8a33e", "#15212d"];
    const shell = new THREE.MeshPhysicalMaterial({ color: colors[0], metalness: .42, roughness: .34, clearcoat: .58, clearcoatRoughness: .28 });
    const backShell = shell.clone();
    backShell.side = THREE.DoubleSide;
    const gold = new THREE.MeshPhysicalMaterial({ color: colors[1], metalness: .48, roughness: .32, clearcoat: .55, clearcoatRoughness: .27 });
    const dark = new THREE.MeshStandardMaterial({ color: colors[2], metalness: .68, roughness: .34 });
    const edge = new THREE.MeshStandardMaterial({ color: "#56202b", metalness: .72, roughness: .3 });
    const reactor = new THREE.MeshBasicMaterial({ color: "#9df7ff" });
    const glow = new THREE.MeshBasicMaterial({ color: "#19caed", transparent: true, opacity: .3, side: THREE.DoubleSide });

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
      const mesh = add(new THREE.SphereGeometry(radius, 32, 24), material, position);
      mesh.scale.set(...scale);
      return mesh;
    };
    const capsule = (radius: number, length: number, material: THREE.Material, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]) =>
      add(new THREE.CapsuleGeometry(radius, length, 6, 16), material, position, rotation);
    const plate = (points: [number, number][], material: THREE.Material, z: number, depth = .08) => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: .025, bevelThickness: .025 });
      return add(geometry, material, [0, 0, z]);
    };
    if (armor) {
      group.scale.setScalar(1.22);
      group.position.y = -.28;

      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.68, .012, 8, 120), new THREE.MeshBasicMaterial({ color: "#147b9a", transparent: true, opacity: .48 }));
      halo.position.set(0, .05, -.52);
      halo.scale.y = 1.16;
      stage.add(halo);
      const haloInner = new THREE.Mesh(new THREE.TorusGeometry(1.58, .006, 6, 120), new THREE.MeshBasicMaterial({ color: "#2acde7", transparent: true, opacity: .34 }));
      haloInner.position.set(0, .05, -.5);
      haloInner.scale.y = 1.16;
      stage.add(haloInner);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), new THREE.MeshBasicMaterial({ color: "#07111b", transparent: true, opacity: .34 }));
      floor.position.set(0, -1.36, -.14);
      floor.rotation.x = -Math.PI / 2;
      stage.add(floor);

      // Flexible inner frame and segmented torso.
      capsule(.2, .7, dark, [0, .53, 0]);
      add(new THREE.CylinderGeometry(.24, .2, .18, 32), edge, [0, .12, 0]);
      plate([[-.31, 1.14], [-.27, 1.28], [-.18, 1.35], [.18, 1.35], [.27, 1.28], [.31, 1.14], [.27, .84], [.17, .71], [-.17, .71], [-.27, .84]], shell, .08, .16);
      plate([[-.27, 1.18], [-.18, 1.29], [.18, 1.29], [.27, 1.18], [.23, .87], [0, .77], [-.23, .87]], backShell, -.3, .08);
      plate([[-.18, .78], [.18, .78], [.15, .53], [-.15, .53]], edge, -.27, .05);
      add(new THREE.BoxGeometry(.25, .42, .14), dark, [0, .99, -.34]);
      for (let i = 0; i < 4; i++) {
        add(new THREE.BoxGeometry(.22 - i * .02, .035, .025), gold, [0, 1.12 - i * .08, -.42]);
      }
      plate([[-.2, .73], [.2, .73], [.18, .48], [-.18, .48]], gold, .12, .09);
      plate([[-.16, .49], [.16, .49], [.2, .24], [.14, .1], [-.14, .1], [-.2, .24]], shell, .1, .12);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(.29 - i * .025, .038, .22), edge, [0, .43 - i * .075, .19]);
      }
      plate([[-.29, .22], [-.2, .31], [0, .24], [.2, .31], [.29, .22], [.23, .05], [0, -.05], [-.23, .05]], gold, .11, .09);

      // Sculpted chest plates and a raised, light-emitting triangular reactor.
      plate([[-.29, 1.22], [-.13, 1.3], [-.14, 1.06], [-.23, .95], [-.34, 1.08]], gold, .25, .055);
      plate([[.29, 1.22], [.13, 1.3], [.14, 1.06], [.23, .95], [.34, 1.08]], gold, .25, .055);
      const reactorShape = new THREE.Shape();
      reactorShape.moveTo(-.135, .12); reactorShape.lineTo(.135, .12); reactorShape.lineTo(0, -.12); reactorShape.closePath();
      add(new THREE.ExtrudeGeometry(reactorShape, { depth: .025, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .01, bevelThickness: .01 }), glow, [0, .91, .275]);
      const coreShape = new THREE.Shape();
      coreShape.moveTo(-.09, .075); coreShape.lineTo(.09, .075); coreShape.lineTo(0, -.08); coreShape.closePath();
      add(new THREE.ExtrudeGeometry(coreShape, { depth: .04, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .008, bevelThickness: .008 }), reactor, [0, .91, .31]);
      const reactorLight = new THREE.PointLight(0x29dfff, 1.3, 1.2);
      reactorLight.position.set(0, 1, .6);
      group.add(reactorLight);

      // Sealed helmet with layered faceplate, brow, eye lenses and jaw armour.
      sphere(.225, shell, [0, 1.56, .015], [.91, 1.12, .84]);
      plate([[-.19, 1.68], [-.16, 1.76], [.16, 1.76], [.19, 1.68], [.16, 1.48], [.1, 1.38], [-.1, 1.38], [-.16, 1.48]], gold, .2, .12);
      plate([[-.17, 1.74], [-.13, 1.81], [.13, 1.81], [.17, 1.74], [.13, 1.68], [-.13, 1.68]], shell, .16, .08);
      plate([[-.145, 1.64], [-.045, 1.62], [-.065, 1.59], [-.15, 1.6]], reactor, .34, .018);
      plate([[.145, 1.64], [.045, 1.62], [.065, 1.59], [.15, 1.6]], reactor, .34, .018);
      plate([[-.052, 1.57], [.052, 1.57], [.034, 1.45], [0, 1.42], [-.034, 1.45]], shell, .35, .035);
      plate([[-.1, 1.43], [.1, 1.43], [.07, 1.39], [-.07, 1.39]], edge, .31, .04);
      for (const side of [-1, 1]) {
        sphere(.085, gold, [side * .205, 1.55, 0], [.55, 1.15, .75]);
        add(new THREE.CylinderGeometry(.19, .2, .1, 32), edge, [side * .2, 1.53, -.01], [0, 0, Math.PI / 2]);
      }

      for (const side of [-1, 1]) {
        // Broad shoulder shells, plated biceps, articulated elbows and gauntlets.
        sphere(.19, shell, [side * .4, 1.17, 0], [1.25, .95, 1.05]);
        plate([[side * .28, 1.28], [side * .43, 1.38], [side * .57, 1.27], [side * .53, 1.12], [side * .38, 1.08]], gold, .18, .09);
        capsule(.095, .27, dark, [side * .49, .91, 0], [0, 0, side * -.1]);
        plate([[side * .42, 1.05], [side * .53, 1.08], [side * .58, .84], [side * .49, .73], [side * .42, .79]], shell, .16, .08);
        sphere(.105, edge, [side * .52, .69, .015], [1, .85, .95]);
        sphere(.12, gold, [side * .52, .69, .015], [.96, .7, .86]);
        capsule(.09, .28, dark, [side * .54, .48, .015], [0, 0, side * -.025]);
        plate([[side * .44, .61], [side * .61, .61], [side * .63, .39], [side * .56, .32], [side * .43, .38]], gold, .17, .1);
        sphere(.105, shell, [side * .55, .29, .04], [1, .82, .8]);
        add(new THREE.BoxGeometry(.15, .06, .19), edge, [side * .55, .24, .04]);

        // Armoured thighs, knee discs, greaves and shaped boots.
        capsule(.11, .25, dark, [side * .14, -.08, 0]);
        plate([[side * .06, .12], [side * .21, .13], [side * .25, -.13], [side * .17, -.29], [side * .06, -.22]], shell, .1, .1);
        plate([[side * .07, -.21], [side * .17, -.23], [side * .21, -.34], [side * .13, -.4], [side * .06, -.34]], gold, .15, .08);
        capsule(.105, .26, dark, [side * .14, -.48, -.015]);
        plate([[side * .07, -.37], [side * .2, -.39], [side * .21, -.64], [side * .16, -.76], [side * .06, -.72]], shell, .12, .12);
        plate([[side * .085, -.4], [side * .175, -.41], [side * .18, -.64], [side * .09, -.68]], gold, .25, .04);
        add(new THREE.BoxGeometry(.22, .12, .32), dark, [side * .14, -.81, .05]);
        add(new THREE.BoxGeometry(.21, .035, .31), gold, [side * .14, -.745, .08]);
      }
    } else {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(.94, .045, 12, 96), gold);
      group.add(outer);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(.82, .018, 8, 96), new THREE.MeshBasicMaterial({ color: "#4beaff" }));
      group.add(inner);
      const triangle = (radius: number, tube: number, material: THREE.Material, z: number) => {
        const points = [new THREE.Vector3(-radius, radius * .62, z), new THREE.Vector3(radius, radius * .62, z), new THREE.Vector3(0, -radius, z)];
        const path = new THREE.CatmullRomCurve3(points, true, "centripetal", 0);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 3, tube, 12, true), material));
      };
      triangle(.57, .045, gold, .02);
      triangle(.49, .012, new THREE.MeshBasicMaterial({ color: "#6cf2ff" }), .04);
      const coreShape = new THREE.Shape();
      coreShape.moveTo(-.2, .16); coreShape.lineTo(.2, .16); coreShape.lineTo(0, -.2); coreShape.closePath();
      const core = new THREE.Mesh(new THREE.ShapeGeometry(coreShape), new THREE.MeshBasicMaterial({ color: "#8df6ff", side: THREE.DoubleSide }));
      core.position.z = .11; group.add(core);
      const glowMesh = new THREE.Mesh(new THREE.ShapeGeometry(coreShape), glow);
      glowMesh.scale.set(1.35, 1.35, 1); glowMesh.position.z = .09; group.add(glowMesh);
      const lightShape = new THREE.Shape();
      lightShape.moveTo(0, .13); lightShape.lineTo(-.12, -.09); lightShape.lineTo(.12, -.09); lightShape.closePath();
      for (let i = 0; i < 3; i++) {
        const angle = -Math.PI / 2 + i * Math.PI * 2 / 3;
        const panel = new THREE.Mesh(new THREE.ShapeGeometry(lightShape), new THREE.MeshBasicMaterial({ color: "#63eaff", side: THREE.DoubleSide }));
        panel.position.set(Math.cos(angle) * .72, Math.sin(angle) * .72, .03);
        panel.rotation.z = angle + Math.PI / 2;
        group.add(panel);
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(.19, .018, 5, 3), dark);
        bezel.position.copy(panel.position); bezel.rotation.z = panel.rotation.z; group.add(bezel);
      }
      for (let i = 0; i < 3; i++) {
        const angle = -Math.PI / 2 + i * Math.PI * 2 / 3;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(.045, .43, .08), dark);
        brace.position.set(Math.cos(angle) * .54, Math.sin(angle) * .54, -.04);
        brace.rotation.z = angle + Math.PI / 2; group.add(brace);
      }
    }

    if (armor && modelUrl) {
      new GLTFLoader().load(modelUrl, ({ scene: model }) => {
        if (cancelled) return;
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const scale = 2.65 / Math.max(size.x, size.y, size.z, .001);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -bounds.min.y * scale - .81, -center.z * scale);
        group.visible = false;
        group.add(model);
        setLoadError("");
      }, undefined, () => {
        if (!cancelled) setLoadError("This GLB could not be loaded. Please try another exported model.");
      });
    }

    let down = false;
    let lastX = 0;
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown") {
        down = true;
        lastX = event.clientX;
        lastInteraction = performance.now();
        renderer.domElement.setPointerCapture(event.pointerId);
      } else if (event.type === "pointermove" && down) {
        group.rotation.y += (event.clientX - lastX) * .009;
        lastX = event.clientX;
        lastInteraction = performance.now();
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);
    let frame = 0;
    let lastInteraction = performance.now();
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (!down && performance.now() - lastInteraction > 1800 && !uploadedModel) group.rotation.y += .0022;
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
      cancelled = true;
      if (modelUrl) URL.revokeObjectURL(modelUrl);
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
  }, [armor, mark, uploadedModel]);

  return <div className={`model-view ${armor ? "armor-view" : ""}`}>
    <div ref={host}/>
    <span className="model-mark">{mark} / {uploadedModel ? uploadedModel.name : armor ? "ARMOUR MODEL" : "INTERACTIVE MODEL"}</span>
    <span className="model-drag">DRAG TO ROTATE</span>
    {armor && <div className="model-actions">
      {uploadedModel && <button onClick={() => setUploadedModel(null)}>RESTORE SUIT</button>}
      <button onClick={() => setLabOpen(true)}>AI MODEL LAB</button>
    </div>}
    {loadError && <div className="model-load-error">{loadError}</div>}
    {labOpen && <div className="model-lab-overlay">
      <header><div><b>AI MODEL LAB</b><span>HUNYUAN 3D · PUBLIC DEMO</span></div><button onClick={() => setLabOpen(false)}>CLOSE ×</button></header>
      <section className="model-lab-body">
        <div className="model-lab-card">
          <div className="model-lab-title">GENERATE A SUIT</div>
          <div className="model-lab-desc">Open the free Hunyuan 3D generator, describe your armour, then download the exported .glb model.</div>
          <a href={generatorUrl} target="_blank" rel="noreferrer noopener" className="model-lab-primary">OPEN GENERATOR IN NEW TAB ↗</a>
        </div>
        <div className="model-lab-card">
          <div className="model-lab-title">IMPORT MODEL</div>
          <div className="model-lab-desc">Choose a downloaded .glb file to view and rotate it in the armour viewer.</div>
          <label className="model-lab-file">IMPORT DOWNLOADED GLB<input type="file" accept=".glb,model/gltf-binary" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (!file.name.toLowerCase().endsWith(".glb")) {
              setLoadError("Please choose an exported .glb model.");
              return;
            }
            setUploadedModel(file);
            setLoadError("");
            setLabOpen(false);
          }}/></label>
        </div>
      </section>
      <footer className="model-lab-footer"><small>The provider handles generation and may impose queues or limits. Imported models are viewed locally in this app.</small></footer>
    </div>}
  </div>;
}