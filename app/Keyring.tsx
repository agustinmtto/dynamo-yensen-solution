"use client";
import { useEffect, useRef } from "react";

export default function Keyring() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = el.current!;
    let disposed = false;
    let cleanup = () => {};
    async function render() {
      const T = await import("three");
      if (disposed) return;
      const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(560, 400, false);
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(35, 1.4, 0.1, 50);
      camera.position.z = 8;
      const object = new T.Group();
      scene.add(object);
      const gold = new T.MeshStandardMaterial({
        color: 0xffbd21,
        metalness: 0.27,
        roughness: 0.3,
      });
      const chrome = new T.MeshStandardMaterial({
        color: 0xe4e4ee,
        metalness: 0.66,
        roughness: 0.24,
      });
      const ink = new T.MeshStandardMaterial({
        color: 0x19191d,
        roughness: 0.42,
      });
      const shape = new T.Shape();
      shape
        .moveTo(-1.65, -1)
        .lineTo(1.65, -1)
        .quadraticCurveTo(2, -1, 2, -0.65)
        .lineTo(2, 0.65)
        .quadraticCurveTo(2, 1, 1.65, 1)
        .lineTo(-1.65, 1)
        .quadraticCurveTo(-2, 1, -2, 0.65)
        .lineTo(-2, -0.65)
        .quadraticCurveTo(-2, -1, -1.65, -1);
      const hole = new T.Path();
      hole.absarc(-1.59, 0, 0.17, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      const plate = new T.ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelSize: 0.055,
        bevelThickness: 0.06,
        bevelSegments: 5,
        curveSegments: 36,
      });
      const tag = new T.Mesh(plate, gold);
      tag.position.z = -0.07;
      object.add(tag);
      const border = new T.Mesh(plate, ink);
      border.scale.set(1.025, 1.045, 0.94);
      border.position.z = -0.18;
      object.add(border);
      const eye = new T.Mesh(new T.TorusGeometry(0.188, 0.045, 16, 50), chrome);
      eye.position.set(-1.59, 0, 0.136);
      object.add(eye);
      const loop = new T.Mesh(new T.TorusGeometry(0.44, 0.06, 16, 72), chrome);
      loop.position.x = -2;
      loop.rotation.x = 1.16;
      object.add(loop);
      const ring = new T.Mesh(new T.TorusGeometry(0.8, 0.072, 24, 112), chrome);
      ring.position.x = -3.13;
      ring.rotation.y = 0.3;
      object.add(ring);
      const texture = new T.TextureLoader().load("/brand.png", () => {
        if (!disposed) draw();
      });
      texture.colorSpace = T.SRGBColorSpace;
      texture.repeat.set(0.577, 0.198);
      texture.offset.set(0.21, 0.364);
      const logoMaterial = new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
      });
      logoMaterial.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          "#include <map_fragment>\n diffuseColor.a=1.-smoothstep(0.025,0.46,diffuseColor.g);diffuseColor.rgb=vec3(.008);",
        );
      };
      const logo = new T.Mesh(new T.PlaneGeometry(2.83, 0.97), logoMaterial);
      logo.position.set(0.22, 0, 0.135);
      object.add(logo);
      scene.add(new T.HemisphereLight(0xfffaff, 0xbac5dd, 1.95));
      for (const [x, y, z, i] of [
        [-3, 4, 5, 2.3],
        [2, 3, -4, 4],
        [4, -2, 2, 1.4],
      ]) {
        const light = new T.DirectionalLight(0xffffff, i);
        light.position.set(x, y, z);
        scene.add(light);
      }
      object.position.x = 0.64;
      object.rotation.set(0.2, -0.32, -0.31);
      const draw = () => renderer.render(scene, camera);
      const move = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        object.rotation.y = ((e.clientX - r.left) / r.width - 0.5) * 1.75;
        object.rotation.x = ((e.clientY - r.top) / r.height - 0.5) * 1.3;
        draw();
      };
      host.appendChild(renderer.domElement);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        host.addEventListener("pointermove", move);
      draw();
      cleanup = () => {
        host.removeEventListener("pointermove", move);
        renderer.domElement.remove();
        scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            o.material.dispose();
          }
        });
        texture.dispose();
        renderer.dispose();
      };
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          render().catch(() => {
            host.classList.add("fallback");
          });
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(host);
    return () => {
      disposed = true;
      observer.disconnect();
      cleanup();
    };
  }, []);
  return (
    <div
      className="key"
      ref={el}
      aria-label="Llavero de Yensen en 3D"
      role="img"
    />
  );
}
