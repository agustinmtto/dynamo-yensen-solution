"use client";
import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Heart,
  Menu,
  SlidersHorizontal,
  MapPin,
  Search,
  X,
  Check,
  MoveRight,
  CarFront,
} from "lucide-react";
import { Film, Mark, WhatsApp } from "./Showroom";
import "./showroom.css";
import { FaInstagram } from "react-icons/fa";
import {
  Logo,
  Modal,
  Gallery,
  Photo,
  Specs,
  useCatalog,
  values,
} from "./shared";
import {
  Car,
  available,
  clean,
  id,
  priceLabel,
  unitLabel,
  Client,
} from "./model";
import Keyring from "./Keyring";

const highlights = [
  { name: "Fiat Cronos", film: "cronos" },
  { name: "Fiat Titano", film: "titano" },
] as const;
const instagram = "https://www.instagram.com/yensen_automotores/";
const defaults = {
  brand: "",
  q: "",
  gear: "",
  max: "",
  condition: "Todos",
  saved: false,
  order: "recent",
};
type View =
  "detail" | "contact" | "finance" | "sent" | "menu" | "filters" | null;
export default function Home({ initial }: { initial: Car[] | null }) {
  const { data, save, error, reload } = useCatalog(initial);
  const [slide, setSlide] = useState(0),
    [view, setView] = useState<View>(null),
    [selected, select] = useState("");
  const [filters, filter] = useState(defaults);
  const [sending, send] = useState(false),
    [problem, report] = useState(false);
  const touch = useRef(0);
  const stock = available(data.cars);
  const brands = Array.from(
    new Set(stock.map((c) => c.name.split(" ")[0])),
  ).sort();
  const featured = highlights.flatMap(({ name, film }) => {
    const unit = stock.find((c) => clean(c.name) === clean(name));
    return unit ? [{ unit, film }] : [];
  });
  const prices = stock.some((c) => c.price !== null);
  const current = slide % (featured.length || 1),
    hero = featured[current]?.unit,
    car = stock.find((c) => c.id === selected);
  const move = (n: number) =>
    setSlide((current + n + featured.length) % featured.length);
  const change = (updates: Partial<typeof filters>) =>
    filter({ ...filters, ...updates });
  const fav = (key: string) => data.favorites.includes(key);
  function favorite(c: Car) {
    return (
      <button
        className={"circle heart " + (fav(c.id) ? "saved" : "")}
        aria-label={
          (fav(c.id) ? "Quitar de favoritos " : "Guardar ") + unitLabel(c)
        }
        aria-pressed={fav(c.id)}
        onClick={() =>
          save({
            favorites: fav(c.id)
              ? data.favorites.filter((k) => k !== c.id)
              : [...data.favorites, c.id],
          })
        }
      >
        <Heart size={20} fill={fav(c.id) ? "currentColor" : "none"} />
      </button>
    );
  }
  const open = (v: View, c?: Car) => {
    report(false);
    select(c?.id || "");
    setView(v);
  };
  const close = () => setView(null);
  const num = (n: number) => String(n).padStart(2, "0");
  const saved = stock.filter((c) => fav(c.id)).length;
  const cars = stock.filter(
    (c) =>
      (!filters.saved || fav(c.id)) &&
      (!filters.brand || c.name.split(" ")[0] === filters.brand) &&
      (!filters.gear || filters.gear === c.gear) &&
      (!prices ||
        !filters.max ||
        (c.price !== null && c.price <= Number(filters.max))) &&
      (filters.condition === "Todos" ||
        (filters.condition === "0 km"
          ? c.km === 0
          : c.km !== null && c.km > 0)) &&
      clean(
        [c.name, c.version, c.year, c.gear, c.fuel, c.note]
          .filter(Boolean)
          .join(" "),
      ).includes(clean(filters.q)),
  );
  if (filters.order === "asc" || filters.order === "desc") {
    const sign = filters.order === "asc" ? 1 : -1;
    cars.sort((a, b) =>
      a.price === null
        ? Number(b.price !== null)
        : b.price === null
          ? -1
          : sign * (a.price - b.price),
    );
  }
  if (filters.order === "km")
    cars.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
  if (filters.order === "year")
    cars.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const count = [
    filters.q,
    filters.gear,
    filters.max,
    filters.order !== "recent",
  ].filter(Boolean).length;
  const links = (
    <>
      <a href="#inicio" onClick={close}>
        Inicio
      </a>
      <a
        href="#stock"
        onClick={() => {
          filter(defaults);
          close();
        }}
      >
        Vehículos
      </a>
      <button onClick={() => open("finance", hero)}>Financiación</button>
      <a onClick={close} href="#nosotros">
        Nosotros
      </a>
    </>
  );
  const contact = <WhatsApp styleName="btn contact">Contactanos</WhatsApp>;
  return (
    <main>
      <section
        id="inicio"
        className={"hero showroom " + (hero ? "cinema" : "noFeature")}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = touch.current - e.changedTouches[0].clientX;
          if (Math.abs(dx) > 70 && featured.length > 1) move(dx > 0 ? 1 : -1);
        }}
      >
        <header className="shell">
          <Logo />
          <nav>{links}</nav>
          <div className="row">
            <a
              className="wishlist"
              aria-label="Mis favoritos"
              href="#stock"
              onClick={() => filter({ ...defaults, saved: true })}
            >
              <Heart size={22} />
              {saved > 0 && <sup>{saved}</sup>}
            </a>
            {contact}
            <button
              className="mobile"
              onClick={() => open("menu")}
              aria-label="Menú"
            >
              <Menu />
            </button>
          </div>
        </header>
        <div
          className="shell intro"
          key={hero?.id || "empty"}
          aria-live="polite"
        >
          {hero ? (
            <>
              <div className="eyebrow">Vehículo destacado</div>
              <h1>{hero.name}</h1>
              <p>
                {[hero.version, hero.km === 0 ? "0 km" : hero.year]
                  .filter(Boolean)
                  .join(" · ") || "Yensen Automotores"}
              </p>
              <Film model={featured[current].film} name={hero.name} hero />
              <div className="specs">
                <span>Video de referencia</span>
              </div>
              <div className="row">
                <button
                  className="btn primary"
                  onClick={() => open("detail", hero)}
                >
                  Ver vehículo <ArrowUpRight size={20} />
                </button>
                <WhatsApp car={hero} styleName="btn outline" />
                {favorite(hero)}
              </div>
            </>
          ) : (
            <>
              <h1>Yensen</h1>
              <p>San Guillermo, Santa Fe</p>
              <a
                href="#stock"
                className="btn primary"
                onClick={() => filter(defaults)}
              >
                Ver stock <ArrowRight size={19} />
              </a>
            </>
          )}
        </div>
        <div className="shell controls">
          {featured.length > 1 && (
            <>
              <button
                className="circle"
                aria-label="Vehículo anterior"
                onClick={() => move(-1)}
              >
                <ArrowLeft size={19} />
              </button>
              <button
                className="circle"
                aria-label="Vehículo siguiente"
                onClick={() => move(1)}
              >
                <ArrowRight size={19} />
              </button>
              <div className="counter">
                {num(current + 1)}
                <div>
                  {featured.map(({ unit: c }, i) => (
                    <button
                      className={current === i ? "active" : ""}
                      aria-pressed={current === i}
                      key={c.id}
                      aria-label={"Mostrar " + c.name}
                      onClick={() => setSlide(i)}
                    />
                  ))}
                </div>
                <span>{num(featured.length)}</span>
              </div>
            </>
          )}
          <a href="#nosotros" className="location">
            <MapPin size={16} />
            San Guillermo, Santa Fe
          </a>
        </div>
      </section>
      {!!featured.length && (
        <section className="shell selection" id="destacados">
          <div className="sectionTitle">
            <h2>
              Vehículos destacados<b>.</b>
            </h2>
            <a href="#stock" onClick={() => filter(defaults)}>
              Ver stock <ArrowRight size={18} />
            </a>
          </div>
          <div className="picks">
            {featured.map(({ unit: c, film }) => (
              <article className="pick" key={c.id}>
                <Film model={film} name={c.name} />
                <button
                  onClick={() => open("detail", c)}
                  aria-label={"Ver " + c.name + " destacado"}
                >
                  <span className="pickCopy">
                    <span>
                      {[c.version, c.year, c.km === 0 ? "0 km" : null]
                        .filter(Boolean)
                        .join(" · ") || "Ver vehículo"}
                    </span>
                    <strong>{c.name}</strong>
                  </span>
                  <span className="circle">
                    <ArrowUpRight size={20} />
                  </span>
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      {brands.length > 0 && (
        <section className="shell makes" aria-label="Marcas en stock">
          <h3>Marcas en stock</h3>
          <div>
            {brands.map((brand) => (
              <a
                key={brand}
                href="#stock"
                onClick={() => filter({ ...defaults, brand })}
              >
                <Mark name={brand} />
              </a>
            ))}
          </div>
        </section>
      )}
      <section className="shell stock" id="stock">
        <div className="stockTop">
          <h2>
            {filters.saved ? "Mis favoritos" : "Vehículos en stock"}
            <b>.</b>
          </h2>
          <div className="row">
            <div className="tabs">
              {[
                "Todos",
                "0 km",
                ...(stock.some((c) => c.km !== null && c.km > 0)
                  ? ["Usados"]
                  : []),
              ].map((t) => (
                <button
                  className={filters.condition === t ? "chosen" : ""}
                  aria-pressed={filters.condition === t}
                  key={t}
                  onClick={() => change({ condition: t })}
                >
                  {t}
                </button>
              ))}
            </div>
            <button className="btn secondary" onClick={() => open("filters")}>
              <SlidersHorizontal size={17} />
              Filtros{count ? " (" + count + ")" : ""}
            </button>
          </div>
        </div>
        {(count > 0 || filters.brand || filters.saved) && (
          <div className="criteria">
            {filters.brand && filters.brand + " · "}
            {cars.length} {cars.length === 1 ? "resultado" : "resultados"}{" "}
            <button onClick={() => filter(defaults)}>
              {filters.saved ? "Volver al stock" : "Limpiar filtros"}{" "}
              <X size={14} />
            </button>
          </div>
        )}
        <div className="grid">
          {cars.map((c) => (
            <article className="card" key={c.id}>
              <button className="cardButton" onClick={() => open("detail", c)}>
                <div className="media">
                  <span
                    className="scan"
                    style={
                      {
                        "--cover": "url(" + c.photo + ")",
                      } as React.CSSProperties
                    }
                  >
                    <Photo car={c} />
                  </span>
                  {c.km !== null && (
                    <span className="label">
                      {c.km === 0 ? "0 km" : "Usado"}
                    </span>
                  )}
                </div>
                <div className="info">
                  <h3>
                    {c.name}
                    <ArrowUpRight size={22} />
                  </h3>
                  <p>{c.version || (c.note?.split(".")[0] ?? "")}</p>
                  <Specs car={c} />
                </div>
              </button>
              <div className="priceRow">
                <strong>{priceLabel(c.price)}</strong>
                <WhatsApp car={c} styleName="quick" />
              </div>
              {favorite(c)}
            </article>
          ))}
        </div>
        {!cars.length && (
          <div className="empty">
            <CarFront />
            {error ? (
              <>
                <h3 role="alert">No pudimos cargar el catálogo.</h3>
                <button className="btn" onClick={reload}>
                  Reintentar
                </button>
              </>
            ) : !stock.length ? (
              <h3 role="status">Por ahora no hay vehículos disponibles.</h3>
            ) : (
              <>
                <h3>
                  {filters.saved && !saved
                    ? "Todavía no guardaste vehículos disponibles"
                    : "No hay vehículos con esos filtros"}
                </h3>
                <button className="btn" onClick={() => filter(defaults)}>
                  Ver todo el stock
                </button>
              </>
            )}
            {!stock.length && (
              <WhatsApp styleName="btn contact">
                Consultar disponibilidad
              </WhatsApp>
            )}
          </div>
        )}
      </section>
      <section id="nosotros">
        <div className="shell about">
          <div>
            <div className="eyebrow">San Guillermo, Santa Fe</div>
            <h2>
              Más de 18 años en el camino<b>.</b>
            </h2>
            <p>
              En Yensen Automotores te acompañamos a elegir tu próximo vehículo.
              Trabajamos con 0 km y usados seleccionados, y te asesoramos sobre
              financiación.
            </p>
            <div className="row">
              <WhatsApp styleName="btn contact" intent="salon">
                +54 9 3562 56-9930
              </WhatsApp>
              <a
                className="circle"
                aria-label="Instagram de Yensen"
                href={instagram}
                target="_blank"
                rel="noreferrer"
              >
                <FaInstagram size={20} />
              </a>
            </div>
          </div>
          <Keyring />
        </div>
      </section>
      <footer className="shell">
        <Logo />
        <span>Catálogo Yensen · Disponibilidad a confirmar</span>
        <a href="/gestion">
          Acceso al panel <ArrowUpRight size={16} />
        </a>
      </footer>
      {view === "menu" && (
        <Modal title="Menú" close={close}>
          <nav className="menu">
            {links}
            {contact}
            <a href="/gestion">Panel de gestión</a>
          </nav>
        </Modal>
      )}
      {view === "filters" && (
        <Modal title="Filtros" close={close}>
          <form
            className="pad"
            onSubmit={(e) => {
              e.preventDefault();
              const get = values(e.currentTarget);
              change({
                q: get("q"),
                gear: get("gear"),
                max: get("max"),
                order: get("order"),
              });
              close();
            }}
          >
            <h2>Filtros</h2>
            <label>
              Marca, modelo o año
              <input
                name="q"
                defaultValue={filters.q}
                placeholder="Ej. Toyota, S10 o 2025"
              />
            </label>
            {prices && (
              <label>
                Precio máximo en pesos
                <input
                  type="number"
                  min="1"
                  name="max"
                  defaultValue={filters.max}
                  placeholder="Sin límite"
                />
              </label>
            )}
            <label>
              Transmisión
              <select name="gear" defaultValue={filters.gear}>
                <option value="">Todas</option>
                <option>Automática</option>
                <option>Manual</option>
              </select>
            </label>
            <label>
              Ordenar por
              <select name="order" defaultValue={filters.order}>
                <option value="recent">Orden del catálogo</option>
                <option value="year">Más recientes</option>
                {prices && (
                  <>
                    <option value="asc">Menor precio</option>
                    <option value="desc">Mayor precio</option>
                  </>
                )}
                <option value="km">Menor kilometraje</option>
              </select>
            </label>
            <div className="row">
              <button className="btn">
                <Search size={17} />
                Aplicar filtros
              </button>
              <button
                type="button"
                onClick={() => {
                  filter(defaults);
                  close();
                }}
              >
                Limpiar
              </button>
            </div>
          </form>
        </Modal>
      )}
      {view === "detail" && (
        <Modal title="Ficha del vehículo" wide close={close}>
          {car ? (
            <div className="detail">
              <Gallery car={car} />
              <div className="pad">
                <small>
                  Yensen Automotores · {car.km === 0 ? "0 km" : "San Guillermo"}
                </small>
                <h2>{car.name}</h2>
                {car.version && <p>{car.version}</p>}
                <Specs car={car} />
                {car.note && <p>{car.note}</p>}
                <h3>
                  {priceLabel(car.price)}
                  {car.price !== null ? " ARS" : ""}
                </h3>
                <div className="row">
                  <WhatsApp styleName="btn" car={car}>
                    Consultar por WhatsApp
                  </WhatsApp>
                  {favorite(car)}
                </div>
                <button
                  className="textLink"
                  onClick={() => open("finance", car)}
                >
                  Consultar por financiación <MoveRight size={17} />
                </button>
                <button
                  className="formLink"
                  onClick={() => open("contact", car)}
                >
                  Dejar una consulta
                </button>
                <small>Confirmá disponibilidad y condiciones con Yensen.</small>
              </div>
            </div>
          ) : (
            <div className="pad">La unidad ya no está disponible.</div>
          )}
        </Modal>
      )}
      {(view === "contact" || view === "finance") && (
        <Modal title="Consulta" close={close}>
          <form
            className="pad"
            onSubmit={async (e) => {
              e.preventDefault();
              const get = values(e.currentTarget);
              const client: Client = {
                id: id(),
                name: get("name"),
                phone: get("phone"),
                car: car?.id || "",
                note: get("note"),
                source: view === "finance" ? "Financiación web" : "Portal",
                stage: "Nuevo",
                follow: "",
              };
              send(true);
              report(false);
              try {
                const res = await fetch("/api/catalogo", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(client),
                });
                if (!res.ok) throw Error();
                setView("sent");
              } catch {
                report(true);
              } finally {
                send(false);
              }
            }}
          >
            <h2>{view === "finance" ? "Financiación" : "Contactanos"}</h2>
            {car && <h3>{unitLabel(car)}</h3>}
            {view === "finance" && (
              <WhatsApp car={car} styleName="btn" intent="financiacion">
                Financiación por WhatsApp
              </WhatsApp>
            )}
            <p>
              Completá los campos obligatorios (*) para que Yensen pueda
              responderte.
            </p>
            <label>
              Nombre *
              <input
                name="name"
                required
                pattern=".*\S.*"
                placeholder="Nombre y apellido"
                maxLength={80}
              />
            </label>
            <label>
              WhatsApp *
              <input
                name="phone"
                required
                type="tel"
                pattern="(?=(?:\D*\d){7,15}\D*$)[0-9 +\-]+"
                placeholder="Ej. 3562 000000"
                title="Ingresá de 7 a 15 dígitos"
              />
            </label>
            <label>
              Mensaje *
              <textarea
                name="note"
                required
                maxLength={500}
                defaultValue={
                  "Hola, quisiera conocer " +
                  (view === "finance"
                    ? "las opciones de financiación"
                    : "más detalles") +
                  (car ? " para el " + unitLabel(car) : "") +
                  "."
                }
              />
            </label>
            {problem && (
              <p role="alert">
                No pudimos registrar la consulta. Probá por WhatsApp.
              </p>
            )}
            <button className="btn secondary" disabled={sending}>
              {sending ? "Enviando…" : "Enviar consulta"}{" "}
              <ArrowRight size={18} />
            </button>
            <a
              href={instagram}
              className="textLink"
              target="_blank"
              rel="noreferrer"
            >
              <FaInstagram />
              Abrir Instagram de Yensen
            </a>
          </form>
        </Modal>
      )}
      {view === "sent" && (
        <Modal title="Consulta registrada" close={close}>
          <div className="pad">
            <Check />
            <h2>Consulta recibida</h2>
            <p>Tu mensaje quedó registrado en Yensen.</p>
            <button onClick={close}>Volver al portal</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
