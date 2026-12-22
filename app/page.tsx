import { connection } from "next/server";
import Portal from "./Portal";
import { publicStock } from "../src/server/catalog";
export default async function Page() {
  await connection();
  return <Portal initial={await publicStock()} />;
}
