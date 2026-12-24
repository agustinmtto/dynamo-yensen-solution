// Fallar antes del servidor de Playwright o de cualquier escritura en Docker.
const suffix = process.env.YENSEN_TEST_STACK;
export const localUrl = "http://127.0.0.1:55321";
if (!suffix || !/^[a-f0-9]{7}$/.test(suffix))
  throw Error("Definí YENSEN_TEST_STACK con el sufijo del entorno descartable.");
if (process.env.SUPABASE_URL !== localUrl)
  throw Error("Las pruebas requieren SUPABASE_URL=" + localUrl);
export const localContainer = "supabase_db_Yensen_E2E_" + suffix;
export const inbox = "http://127.0.0.1:55324/api/v1";
