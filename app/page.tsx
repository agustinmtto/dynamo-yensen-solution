import { connection } from "next/server";
import Portal from "./Portal";
import { publicStock } from "./api/storage";
export default async function Page() {
  await connection();
  return <Portal initial={publicStock()} />;
}
