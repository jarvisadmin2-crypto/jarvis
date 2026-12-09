import { useEffect, useRef } from "react";
import * as THREE from "three";

type Props = { armor?: boolean; mark?: string };

export default function ModelViewer({ armor = false, mark = "MK-III" }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#08111b");
    const camera = new THREE.PerspectiveCamera(36, element.clientWidth / Math.max(1, element.clientHeight), .1, 100);
    camera.position.set(0, 1.4, 5.6);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    element.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0x93d8ff, 2));
    const key = new THREE.DirectionalLight(0x6deaff, 3);
    key.position.set(3, 4, 5);
    scene.add(key);
    const group = new THREE.Group();
    scene.add(group);
    const shell = new THREE.MeshStandardMaterial({ color: armor ? "#ab2939" : "#1489b8", metalness: .78, roughness: .25 });
    const plate = new THREE.MeshStandardMaterial({ color: armor ? "#d99b43" : "#21d4ed", metalness: .8, roughness: .2 });
    const dark = new THREE.MeshStandardMaterial({ color: "#182a3a", metalness: .75, roughness: .3 });
    const sphere = (radius: number, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 18), material);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      group.add(mesh);
      return mesh;
    };

    if (armor) {
      sphere(.35, shell, 0, 1.2, 0, .85, 1.15, .7);
      sphere(.2, plate, 0, 1.6, .08, .85, 1, .7);
      sphere(.12, new THREE.MeshBasicMaterial({ color: "#4bf2ff" }), 0, 1.64, .2, 1, .4, .3);
      sphere(.11, plate, -.39, 1.2, 0, 1.6, 1, .8);
      sphere(.11, plate, .39, 1.2, 0, 1.6, 1, .8);
      sphere(.14, shell, -.18, .66, 0, .72, 1.7, .8);
      sphere(.14, shell, .18, .66, 0, .72, 1.7, .8);
      sphere(.09, shell, -.19, .2, 0, .8, 2, .8);
      sphere(.09, shell, .19, .2, 0, .8, 2, .8);
      sphere(.11, dark, -.27, -.2, .03, .8, 1.4, .8);
      sphere(.11, dark, .27, -.2, .03, .8, 1.4, .8);
    } else {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(.94, .045, 12, 96), plate);
      group.add(outer);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(.82, .018, 8, 96), new THREE.MeshBasicMaterial({ color: "#4beaff" }));
      group.add(inner);
      const triangle = (radius: number, tube: number, material: THREE.Material, z: number) => {
        const points = [new THREE.Vector3(-radius, radius * .62, z), new THREE.Vector3(radius, radius * .62, z), new THREE.Vector3(0, -radius, z)];
        const path = new THREE.CatmullRomCurve3(points, true, "centripetal", 0);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 3, tube, 12, true), material));
      };
      triangle(.57, .045, plate, .02);
      triangle(.49, .012, new THREE.MeshBasicMaterial({ color: "#6cf2ff" }), .04);
      const coreShape = new THREE.Shape();
      coreShape.moveTo(-.2, .16); coreShape.lineTo(.2, .16); coreShape.lineTo(0, -.2); coreShape.closePath();
      const core = new THREE.Mesh(new THREE.ShapeGeometry(coreShape), new THREE.MeshBasicMaterial({ color: "#8df6ff", side: THREE.DoubleSide }));
      core.position.z = .11; group.add(core);
      const glow = new THREE.Mesh(new THREE.ShapeGeometry(coreShape), new THREE.MeshBasicMaterial({ color: "#28dff6", transparent: true, opacity: .28, side: THREE.DoubleSide }));
      glow.scale.set(1.35, 1.35, 1); glow.position.z = .09; group.add(glow);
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

    let down = false;
    let lastX = 0;
    let dragged = false;
    const pointer = (event: PointerEvent) => {
      if (event.type === "pointerdown") {
        down = true;
        lastX = event.clientX;
        dragged = true;
        renderer.domElement.setPointerCapture(event.pointerId);
      } else if (event.type === "pointermove" && down) {
        group.rotation.y += (event.clientX - lastX) * .009;
        lastX = event.clientX;
      } else down = false;
    };
    renderer.domElement.addEventListener("pointerdown", pointer);
    renderer.domElement.addEventListener("pointermove", pointer);
    renderer.domElement.addEventListener("pointerup", pointer);
    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (!dragged) group.rotation.y += .003;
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
      renderer.dispose();
      element.removeChild(renderer.domElement);
    };
  }, [armor]);

  return <div className="model-view"><div ref={host} /><span className="model-mark">{mark} / INTERACTIVE MODEL</span><span className="model-drag">DRAG TO ROTATE</span></div>;
}
