// Dos destinos permitidos. Nunca ejecutar este recorrido sobre un proyecto remoto.
const suffix = process.env.YENSEN_TEST_STACK;
if (suffix && !/^[a-f0-9]{7}$/.test(suffix))
  throw Error("Nombre de prueba no válido");
export const localUrl = suffix
  ? "http://127.0.0.1:55321"
  : "http://127.0.0.1:54321";
export const localContainer = suffix
  ? "supabase_db_Yensen_E2E_" + suffix
  : "supabase_db_Yensen_Software";
export const inbox = suffix
  ? "http://127.0.0.1:55324/api/v1"
  : "http://127.0.0.1:54324/api/v1";
