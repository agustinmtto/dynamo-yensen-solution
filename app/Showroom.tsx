"use client";
import { useRef, useState, useEffect } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import type { IconType } from "react-icons";
import {
  SiCitroen,
  SiFiat,
  SiRenault,
  SiIveco,
  SiVolkswagen,
  SiToyota,
  SiPeugeot,
  SiFord,
  SiChevrolet,
} from "react-icons/si";
import type { Car } from "./model";
import { whatsapp, type Intent } from "./whatsapp";

const badges: Record<string, IconType> = {
  Citroën: SiCitroen,
  Fiat: SiFiat,
  Renault: SiRenault,
  Iveco: SiIveco,
  Toyota: SiToyota,
  Peugeot: SiPeugeot,
  Volkswagen: SiVolkswagen,
  Ford: SiFord,
  Chevrolet: SiChevrolet,
};
export function Mark({ name }: { name: string }) {
  const Icon = Object.hasOwn(badges, name) ? badges[name] : null;
  return (
    <>
      {Icon && <Icon size={29} aria-hidden />}
      {name}
    </>
  );
}

export function WhatsApp({
  car,
  intent,
  children = "WhatsApp",
  styleName = "",
}: {
  car?: Car;
  intent?: Intent;
  children?: React.ReactNode;
  styleName?: string;
}) {
  const subject =
    intent === "financiacion"
      ? "Financiación"
      : intent === "salon"
        ? "Visita al salón"
        : "Consulta";
  return (
    <a
      target="_blank"
      rel="noopener noreferrer"
      className={"wa " + styleName}
      href={whatsapp(car, intent)}
      aria-label={
        subject +
        " por WhatsApp" +
        (car ? " · " + [car.name, car.year].filter(Boolean).join(" ") : "")
      }
    >
      <FaWhatsapp aria-hidden size={20} />
      {children}
    </a>
  );
}

export function Film({
  model,
  name,
  hero = false,
}: {
  model: "cronos" | "titano";
  name: string;
  hero?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(!hero);
  const [state, update] = useState<
    "idle" | "playing" | "paused" | "end" | "error"
  >("idle");
  function play(el: HTMLVideoElement) {
    if (!el.hasAttribute("src"))
      el.src = matchMedia("(max-width: 700px)").matches
        ? "/" + model + "-mobile.mp4"
        : "/" + model + "-hero.mp4";
    el.muted = true;
    void el.play().catch(() => {
      if (el.isConnected && el.paused && !el.error) {
        setStill(true);
        update("idle");
      }
    });
  }
  useEffect(() => {
    const el = ref.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const conn = (
      navigator as Navigator & { connection?: { saveData: boolean } }
    ).connection;
    if (hero && !motion.matches && !conn?.saveData) play(el);
    else setStill(true);
    function reduce() {
      if (motion.matches) {
        setStill(true);
        el.pause();
        el.removeAttribute("src");
        el.load();
        update("idle");
      }
    }
    motion.addEventListener("change", reduce);
    return () => {
      motion.removeEventListener("change", reduce);
      el.pause();
    };
  }, []);
  const playing = state === "playing";
  function toggle() {
    const el = ref.current!;
    if (el.paused) play(el);
    else el.pause();
  }
  const label = playing
    ? "Pausar animación"
    : state === "end"
      ? "Repetir animación"
      : "Reproducir animación";
  return (
    <div className={hero ? "film" : "previewFilm"}>
      <video
        ref={ref}
        muted
        playsInline
        preload="none"
        aria-label={name + " · Video de referencia de Fiat Argentina"}
        poster={
          "/" +
          model +
          (still || state === "error" ? "-cover.webp" : "-start.webp")
        }
        onClick={toggle}
        onPlay={({ currentTarget }) => {
          document
            .querySelectorAll<HTMLVideoElement>(
              ".film video, .previewFilm video",
            )
            .forEach((video) => {
              if (video !== currentTarget && !video.paused) video.pause();
            });
        }}
        onPlaying={() => update("playing")}
        onPause={(e) => {
          if (!e.currentTarget.ended && e.currentTarget.currentTime > 0)
            update("paused");
        }}
        onEnded={() => update("end")}
        onError={() => update("error")}
      />
      {state !== "error" && (
        <button
          className="circle playback"
          title={label}
          aria-label={label + " · " + name}
          onClick={toggle}
        >
          {playing ? (
            <Pause size={16} />
          ) : state === "end" ? (
            <RotateCcw size={17} />
          ) : (
            <Play size={16} />
          )}
        </button>
      )}
    </div>
  );
}
