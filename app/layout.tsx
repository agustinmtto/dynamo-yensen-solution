import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./styles.css";
export const metadata = {
  title: "Yensen Automotores · San Guillermo",
  description:
    "Catálogo de vehículos nuevos y usados seleccionados en San Guillermo, Santa Fe.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
