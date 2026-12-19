// Exporta docs/catalogo/catalogo.html a PDF (carta, 8 páginas) con Edge en modo headless.
// Uso: node docs/catalogo/exportar.mjs [salida.pdf]
// Sin argumento escribe public/catalogo.pdf, el que se descarga en saltabum.cl/catalogo.pdf.

import { execFileSync } from "node:child_process";
import { existsSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SALIDA = path.resolve(process.argv[2] ?? path.join(AQUI, "..", "..", "public", "catalogo.pdf"));
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

rmSync(SALIDA, { force: true });
execFileSync(EDGE, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  // Perfil aparte: si Edge ya está abierto, sin esto la orden se pasa a esa ventana y no imprime
  `--user-data-dir=${path.join(os.tmpdir(), "saltabum-catalogo-edge")}`,
  "--no-pdf-header-footer",
  "--virtual-time-budget=15000",
  `--print-to-pdf=${SALIDA}`,
  pathToFileURL(path.join(AQUI, "catalogo.html")).href,
], { stdio: "ignore" });

// msedge.exe vuelve al tiro y el PDF se escribe después: esperamos a que aparezca y deje de crecer
let tam = -1;
for (let i = 0; i < 120; i++) {
  await espera(500);
  if (!existsSync(SALIDA)) continue;
  const ahora = statSync(SALIDA).size;
  if (ahora > 0 && ahora === tam) break;
  tam = ahora;
}
if (!existsSync(SALIDA)) throw new Error("Edge no generó el PDF");
console.log(`${path.basename(SALIDA)} · ${(statSync(SALIDA).size / 1024).toFixed(0)} KB`);
