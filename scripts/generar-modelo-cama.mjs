// Genera public/modelos/cama-elastica-v1.glb: la cama elástica armada por código a partir de las fotos reales del
// Seven Fest (Downloads/IMG_3034 a IMG_3036). Modelo simplificado con las medidas de la publicación de Instagram
// (3 × 3 m de base y 4 m de alto) y el espacio libre de 5 × 5 m marcado en el suelo, para reemplazarse por un escaneo.
//
// La cama es redonda: patas en W negras, marco con protector verde agua, lona negra, 8 postes forrados en verde agua
// con arcos negros arriba, malla translúcida alrededor y una escalera negra en la entrada (hacia +x).
// Ejes: y hacia arriba, unidades en metros.
//
// Uso: node scripts/generar-modelo-cama.mjs

import { writeFileSync, mkdirSync } from "node:fs";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

// El exportador usa FileReader para armar el binario; en Node se reemplaza por Blob.arrayBuffer().
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.();
      this.onload?.({ target: this });
    });
  }
};

const DIAMETRO = 3;
const R = DIAMETRO / 2;
const SEGURIDAD = 1;
const ALTO = 4;
/** Altura de la lona sobre el suelo. */
const LONA = 0.95;
const POSTES = 8;

const colores = {
  negro: "#1d1f22",
  agua: "#13897f",
  lona: "#16181a",
  crema: "#e9d9a6",
  malla: "#202428",
  espacio: "#ffffff",
  borde: "#ffffff",
};
const piezas = Object.fromEntries(Object.keys(colores).map((k) => [k, []]));
const agregar = (color, geo) => piezas[color].push(geo.index ? geo.toNonIndexed() : geo);
const poner = (geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) => {
  geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  agregar(color, geo);
};
/** Cilindro entre dos puntos. */
const cilindro = (color, a, b, radio, segs = 16) => {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const geo = new THREE.CylinderGeometry(radio, radio, va.distanceTo(vb), segs);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  const m = va.add(vb).multiplyScalar(0.5);
  geo.translate(m.x, m.y, m.z);
  agregar(color, geo);
};
const punto = (ang, r, y) => [Math.cos(ang) * r, y, Math.sin(ang) * r];

// Marco de acero y protector acolchado verde agua sobre el borde
poner(new THREE.TorusGeometry(R, 0.03, 10, 96), "negro", { y: LONA - 0.04, rx: Math.PI / 2 });
const protector = new THREE.TorusGeometry(R - 0.12, 0.16, 12, 96);
protector.scale(1, 1, 0.28);
poner(protector, "agua", { y: LONA + 0.01, rx: Math.PI / 2 });
// Lona de salto
poner(new THREE.CircleGeometry(R - 0.24, 72), "lona", { y: LONA - 0.01, rx: -Math.PI / 2 });

// Patas en W: 4 pares de patas con su travesaño en el suelo
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
  const a1 = a - 0.32, a2 = a + 0.32;
  cilindro("negro", punto(a1, R, LONA - 0.04), punto(a1, R, 0), 0.025);
  cilindro("negro", punto(a2, R, LONA - 0.04), punto(a2, R, 0), 0.025);
  cilindro("negro", punto(a1, R, 0.02), punto(a2, R, 0.02), 0.022);
}

// Postes forrados y arcos negros arriba; la malla cuelga entre los postes
const angulos = Array.from({ length: POSTES }, (_, i) => (i / POSTES) * Math.PI * 2 + Math.PI / POSTES);
for (const a of angulos) {
  cilindro("negro", punto(a, R, 0), punto(a, R, LONA), 0.025);
  cilindro("agua", punto(a, R, LONA), punto(a, R, ALTO - 0.12), 0.05);
  const [x, y, z] = punto(a, R, ALTO - 0.08);
  poner(new THREE.SphereGeometry(0.045, 12, 8), "crema", { x, y, z });
}
for (let i = 0; i < POSTES; i++) {
  const a0 = angulos[i], a1 = angulos[(i + 1) % POSTES] + (i === POSTES - 1 ? Math.PI * 2 : 0);
  const pts = Array.from({ length: 13 }, (_, k) => {
    const t = k / 12, a = a0 + (a1 - a0) * t;
    return new THREE.Vector3(...punto(a, R, ALTO - 0.1 - Math.sin(t * Math.PI) * 0.35));
  });
  agregar("negro", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.018, 8, false));
}
// Malla: cilindro abierto translúcido desde la lona hasta los arcos (con la abertura de la entrada hacia +x)
const abertura = 0.55;
const malla = new THREE.CylinderGeometry(R - 0.02, R - 0.02, ALTO - 0.45 - LONA, 72, 1, true, Math.PI / 2 + abertura / 2, Math.PI * 2 - abertura);
poner(malla, "malla", { y: (LONA + ALTO - 0.45) / 2 });

// Escalera de tres peldaños frente a la entrada
const ex = R + 0.45;
for (const sz of [1, -1]) {
  cilindro("negro", [ex + 0.25, 0, sz * 0.22], [ex - 0.05, LONA - 0.08, sz * 0.22], 0.02);
  cilindro("negro", [ex - 0.25, 0, sz * 0.22], [ex - 0.05, LONA - 0.08, sz * 0.22], 0.02);
}
for (const t of [0.3, 0.6, 0.9]) {
  const x = ex + 0.25 - 0.3 * t;
  poner(new THREE.BoxGeometry(0.2, 0.03, 0.48), "negro", { x, y: t * (LONA - 0.08) });
}

// Espacio libre (5 × 5 m) translúcido con borde blanco
const E = DIAMETRO + 2 * SEGURIDAD, y = 0.01, b = 0.1;
poner(new THREE.PlaneGeometry(E, E), "espacio", { y, rx: -Math.PI / 2 });
for (const [x, z, w, d] of [[0, -E / 2 + b / 2, E, b], [0, E / 2 - b / 2, E, b], [-E / 2 + b / 2, 0, b, E], [E / 2 - b / 2, 0, b, E]]) {
  poner(new THREE.PlaneGeometry(w, d), "borde", { x, y: y + 0.002, z, rx: -Math.PI / 2 });
}

const escena = new THREE.Scene();
for (const [nombre, lista] of Object.entries(piezas)) {
  if (!lista.length) continue;
  for (const g of lista) g.deleteAttribute("uv");
  const geo = mergeVertices(mergeGeometries(lista), 1e-4);
  const translucida = nombre === "malla" || nombre === "espacio";
  const mat = new THREE.MeshStandardMaterial({
    name: nombre,
    color: new THREE.Color(colores[nombre]),
    roughness: translucida ? 0.9 : 0.55,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: translucida,
    opacity: nombre === "espacio" ? 0.3 : translucida ? 0.35 : 1,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = nombre;
  escena.add(m);
}

const archivo = "cama-elastica-v1.glb";
const tam = new THREE.Box3().setFromObject(escena).getSize(new THREE.Vector3());
new GLTFExporter().parse(
  escena,
  (glb) => {
    mkdirSync("public/modelos", { recursive: true });
    writeFileSync(`public/modelos/${archivo}`, Buffer.from(glb));
    console.log(`${archivo} · ${(glb.byteLength / 1024).toFixed(0)} KB · ${tam.x.toFixed(2)} × ${tam.z.toFixed(2)} m (con espacio libre), ${tam.y.toFixed(2)} m de alto`);
  },
  (e) => {
    throw e;
  },
  { binary: true },
);
