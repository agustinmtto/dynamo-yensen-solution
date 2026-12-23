"use client";
import { useEffect, useRef, useState } from "react";
import { type Car, fmt } from "./model";
import { catalog } from "../src/modules/portal/application/catalog";
import {
  ArrowLeft,
  CalendarDays,
  Gauge,
  Fuel,
  Settings2,
  X,
  CarFront,
} from "lucide-react";
const key = "yensen.favoritos.v3";
type CatalogState = { cars: Car[]; favorites: string[] };
export function useCatalog(initial: Car[] | null) {
  const [data, set] = useState<CatalogState>({
    cars: initial ?? [],
    favorites: [],
  });
  const [error, fail] = useState(initial === null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let pending: AbortController | undefined;
    async function load() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const res = await fetch("/api/catalogo", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const cars = catalog.parse(await res.json());
        if (!controller.signal.aborted) {
          set((d) => ({ ...d, cars }));
          fail(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          set((d) => ({ ...d, cars: [] }));
          fail(true);
        }
      }
    }
    function favorites() {
      try {
        const f = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(f) && f.every((id) => typeof id === "string"))
          set((d) => ({ ...d, favorites: f }));
      } catch {}
    }
    favorites();
    load();
    const timer = setInterval(load, 45000);
    window.addEventListener("focus", load);
    window.addEventListener("storage", favorites);
    return () => {
      pending?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", favorites);
    };
  }, [attempt]);
  function save({ favorites }: Pick<CatalogState, "favorites">) {
    set((d) => ({ ...d, favorites }));
    try {
      localStorage.setItem(key, JSON.stringify(favorites));
    } catch {}
  }
  return {
    data,
    save,
    error,
    reload: () => retry((n) => n + 1),
  };
}
export function Logo() {
  return (
    <a href="/" className="logo" aria-label="Yensen Automotores · Inicio">
      <img src="/brand.png" alt="Yensen Automotores" />
    </a>
  );
}
export function Photo({ car }: { car: Car }) {
  return car.photo ? (
    <img loading="lazy" className="photo" src={car.photo} alt={car.name} />
  ) : (
    <div className="photo blank">
      <CarFront size={44} />
    </div>
  );
}
export function Specs({ car }: { car: Car }) {
  return (
    <div className="specs">
      {car.year !== null && (
        <span>
          <CalendarDays />
          {car.year}
        </span>
      )}
      {car.km !== null && (
        <span>
          <Gauge />
          {fmt(car.km)} km
        </span>
      )}
      {car.fuel && (
        <span>
          <Fuel />
          {car.fuel}
        </span>
      )}
      {car.gear && (
        <span>
          <Settings2 />
          {car.gear}
        </span>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
  wide = false,
  back,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  wide?: boolean;
  back?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <div className="modalHeader">
          {back && (
            <button type="button" className="circle modalBack" aria-label="Volver al registro anterior" title="Volver al registro anterior" onClick={back}>
              <ArrowLeft size={20} />
            </button>
          )}
          <span role="heading" aria-level={2}>{title}</span>
          <button
            type="button"
            className="circle close"
            aria-label="Cerrar"
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function values(form: HTMLFormElement) {
  const d = new FormData(form);
  return (k: string) => String(d.get(k) ?? "").trim();
}

export function Gallery({ car }: { car: Car }) {
  const [index, show] = useState(0);
  const origin = useRef(0);
  const photos = car.gallery;
  if (!photos?.length) return <Photo car={car} />;
  const move = (n: number) => show((index + n + photos.length) % photos.length);
  return (
    <div
      className="gallery"
      role="group"
      aria-label={"Fotos de " + car.name}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
    >
      <div
        className="fullShot"
        onTouchStart={(e) => (origin.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const d = origin.current - e.changedTouches[0].clientX;
          if (Math.abs(d) > 42) move(Math.sign(d));
        }}
      >
        <img src={photos[index]} alt={car.name + " · Foto " + (index + 1)} />
        <span aria-live="polite">
          {index + 1} / {photos.length}
        </span>
      </div>
      <div className="thumbs">
        {photos.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => show(i)}
            aria-pressed={i === index}
            aria-label={"Ver foto " + (i + 1) + " de " + car.name}
          >
            <img src={url} alt="" />
          </button>
        ))}
      </div>
    </div>
  );
}
