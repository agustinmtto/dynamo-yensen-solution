export const phone = "5493562569930";
export type Intent = "disponibilidad" | "financiacion" | "salon";
// Solo texto público de la unidad. El enlace no necesita una ficha ni su ID.
export type Unit = Readonly<{
  name: string;
  version: string;
  year: number | null;
  km: number | null;
}>;

export function whatsapp(car?: Unit, intent: Intent = "disponibilidad") {
  const greeting = "¡Hola, Yensen! ";
  const unit =
    car && intent !== "salon"
      ? [
          car.name,
          car.version,
          car.year,
          car.km === null ? null : car.km.toLocaleString("es-AR") + " km",
        ]
          .filter((v) => v !== null && v !== "")
          .join(" ")
      : "";
  let message = car
    ? "Vi el " +
      unit +
      " en su web. ¿Sigue disponible? ¿Me podrían pasar el precio actualizado y más fotos?"
    : "Estoy buscando un auto. ¿Me cuentan qué vehículos tienen disponibles?";
  if (intent === "financiacion")
    message =
      "Me interesa conocer las opciones de financiación" +
      (car ? " para el " + unit : "") +
      ". ¿Qué anticipo y cuotas ofrecen?";
  if (intent === "salon")
    message =
      "Me gustaría visitar el salón de San Guillermo. ¿Me pasan la dirección y los horarios de atención?";
  return (
    "https://wa.me/" + phone + "?text=" + encodeURIComponent(greeting + message)
  );
}
