import { useEffect, useRef } from "react";
import * as THREE from "three";
import ArmorIllustration from "@/components/ArmorIllustration";

type Props = { armor?: boolean; mark?: string };

export default function ModelViewer({ armor = false, mark = "MK-III" }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element || armor) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#08111b");
    const camera = new THREE.PerspectiveCamera(36, element.clientWidth / Math.max(1, element.clientHeight), .1, 100);
    camera.position.set(0, 0, 5.6);
    camera.lookAt(0, 0, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(element.clientWidth, element.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    element.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0x93d8ff, 2));
    const key = new THREE.DirectionalLight(0x9beeff, 3.5);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x176dbb, 2.5);
    rim.position.set(-3, 1, -4);
    scene.add(rim);
    const group = new THREE.Group();
    scene.add(group);
    const markPalette = mark.includes("SUPERIOR") ? ["#d5dce4", "#f1f5f6"] : mark.includes("DRAGON") ? ["#596a78", "#c28b53"] : ["#c91d35", "#ffc85a"];
    const shell = new THREE.MeshStandardMaterial({ color: armor ? markPalette[0] : "#1489b8", metalness: .62, roughness: .3 });
    const plate = new THREE.MeshStandardMaterial({ color: armor ? markPalette[1] : "#21d4ed", metalness: .58, roughness: .28 });
    const dark = new THREE.MeshStandardMaterial({ color: "#182a3a", metalness: .75, roughness: .3 });
    const energy = new THREE.MeshBasicMaterial({ color: "#8af4ff" });
    const box = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    };
    const sphere = (radius: number, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 18), material);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      group.add(mesh);
      return mesh;
    };
    const limb = (from: THREE.Vector3, to: THREE.Vector3, radius: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * .8, radius, from.distanceTo(to), 8), material);
      mesh.position.copy(from).add(to).multiplyScalar(.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      group.add(mesh);
    };

    if (armor) {
      group.scale.setScalar(1.35);
      group.position.y = -.67;

      const armorPlate = (points: [number, number][], material: THREE.Material, z: number, depth = .055) => {
        const shape = new THREE.Shape();
        shape.moveTo(points[0][0], points[0][1]);
        points.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
        shape.closePath();
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .025, bevelThickness: .025 }), material);
        mesh.position.z = z;
        group.add(mesh);
        return mesh;
      };
      const capsule = (radius: number, length: number, material: THREE.Material, x: number, y: number, z: number, rotation = 0) => {
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 5, 12), material);
        mesh.position.set(x, y, z);
        mesh.rotation.z = rotation;
        group.add(mesh);
        return mesh;
      };

      // Flexible dark undersuit, with fitted plated armour over it.
      capsule(.22, .75, dark, 0, .66, 0);
      box(.3, .2, .3, dark, 0, .19, 0);
      armorPlate([[-.29, 1.23], [-.23, 1.36], [.23, 1.36], [.29, 1.23], [.25, .91], [.18, .78], [-.18, .78], [-.25, .91]], shell, .12, .09);
      armorPlate([[-.2, .78], [.2, .78], [.17, .52], [-.17, .52]], plate, .08, .06);
      armorPlate([[-.13, .48], [.13, .48], [.2, .25], [.15, .12], [-.15, .12], [-.2, .25]], shell, .1, .08);
      for (let i = 0; i < 3; i++) {
        box(.28 - i * .025, .045, .22, dark, 0, .43 - i * .085, .02);
      }

      // Distinctive helmet, brow, faceplate and illuminated eye slits.
      sphere(.235, shell, 0, 1.58, .015, .94, 1.05, .83);
      armorPlate([[-.19, 1.66], [.19, 1.66], [.17, 1.49], [.11, 1.39], [-.11, 1.39], [-.17, 1.49]], plate, .18, .09);
      armorPlate([[-.15, 1.7], [.15, 1.7], [.17, 1.64], [-.17, 1.64]], shell, .16, .05);
      box(.105, .018, .018, energy, -.085, 1.59, .275);
      box(.105, .018, .018, energy, .085, 1.59, .275);
      armorPlate([[-.055, 1.55], [.055, 1.55], [.035, 1.45], [-.035, 1.45]], shell, .29, .025);

      // Chest reactor, framed by sculpted chest plates.
      const chestShape = new THREE.Shape();
      chestShape.moveTo(-.105, .1); chestShape.lineTo(.105, .1); chestShape.lineTo(0, -.09); chestShape.closePath();
      const core = new THREE.Mesh(new THREE.ShapeGeometry(chestShape), energy);
      core.position.set(0, .99, .275); group.add(core);
      const coreFrame = new THREE.Mesh(new THREE.EdgesGeometry(new THREE.ShapeGeometry(chestShape)), new THREE.LineBasicMaterial({ color: "#e2ffff" }));
      coreFrame.position.copy(core.position); coreFrame.scale.set(1.4, 1.4, 1); group.add(coreFrame);
      armorPlate([[-.26, 1.21], [-.12, 1.28], [-.13, 1.12], [-.22, 1.02], [-.29, 1.12]], plate, .23, .035);
      armorPlate([[.26, 1.21], [.12, 1.28], [.13, 1.12], [.22, 1.02], [.29, 1.12]], plate, .23, .035);

      for (const side of [-1, 1]) {
        // Rounded pauldrons, articulated elbows, forearm gauntlets and hands.
        sphere(.205, plate, side * .39, 1.2, 0, 1.18, .88, 1.05);
        capsule(.095, .29, shell, side * .49, .94, 0, side * -.11);
        sphere(.115, dark, side * .52, .73, .015, 1, 1, .9);
        capsule(.105, .27, shell, side * .54, .52, .02, side * -.03);
        capsule(.11, .16, plate, side * .55, .34, .04, side * -.03);
        sphere(.09, dark, side * .55, .21, .04, 1, .8, .9);

        // Layered thigh, knee and calf plates over the inner frame.
        capsule(.12, .25, shell, side * .14, -.04, 0, side * -.025);
        sphere(.125, plate, side * .14, -.24, .015, 1, .75, .9);
        capsule(.115, .27, shell, side * .14, -.46, -.005, side * .015);
        armorPlate([[side * .08, -.32], [side * .2, -.32], [side * .22, -.52], [side * .08, -.55]], plate, .09, .08);
        box(.22, .12, .34, dark, side * .14, -.68, .04);
        box(.2, .045, .35, plate, side * .14, -.62, .055);
      }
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
      if (!dragged) group.rotation.y += .00045;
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
  }, [armor, mark]);

  if (armor) {
    return <div className="model-view armor-view"><ArmorIllustration mark={mark}/><span className="model-mark">{mark} / ARMOUR SCHEMATIC</span><span className="model-drag">DRAG TO TURN</span></div>;
  }

  return <div className="model-view"><div ref={host} /><span className="model-mark">{mark} / INTERACTIVE MODEL</span><span className="model-drag">DRAG TO ROTATE</span></div>;
}
