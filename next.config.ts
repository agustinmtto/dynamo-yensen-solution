export default {
  devIndicators: false,
  poweredByHeader: false,
  // Las acciones de Auth existentes vuelven a /personas con el resultado.
  async redirects() {
    return [
      {
        source: "/personas",
        has: [{ type: "query", key: "estado", value: "(correo|clave|enlace)" }],
        destination: "/personas/clave",
        permanent: false,
      },
    ];
  },
};
