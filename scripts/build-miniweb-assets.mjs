import { readFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash } from "node:crypto";

const m = JSON.parse(await readFile("worker/miniweb-public-assets.json", "utf8"));
// Cambios de los recursos públicos del panel sobre la base verificada de miniwebs.
const cambios = {
  "js/panel-inmobiliaria-inicio.mjs": "514dfa9818c2777887fd8b346a1a8e8a0eda8f285d128b186b973ce6679e79c9",
  "admin/crm.html": "89fbe7c6acfe64678e590d41f95c461ba2e961da1c4fdd2968a4d482b12a1496",
  "admin/nuevo-canal.html": "704b139f997dbf53e920eba471e8bef9ed5453314eb316abe2d482a9debf1a1f",
  "admin/sw.js": "25b2976e5e23f774e122ee8680ec78c6f4aea44af9db0725ef57cb973a296e97",
  "colaboradores/index.html": "5a5c981fad76865ff8aa11671523065e49461d4768e9477b396f0279915c6219",
  "colaboradores/sw.js": "968d07daf4e46d8b01069e52397eea1df4e49235ceae92132888ddab5a723ea4",
  "js/miniweb-selector.mjs": "1fe53d33b91c95194078c007f3ff68324ca5a08857c562b5ddf65776a1e1286c",
  "js/miniweb.mjs": "8e502ef55421e25bbc68f07dc8f1e9ac3237f5a82d29015ad9495f70a9ba642f",
  "css/panel-activo.css": "8235f7c6210c1417adbe55d8582e83ab4a2f72a3bdf12184cb93304567d7abaa",
  "css/panel-inmobiliaria.css": "ad8f7a9a424e65eb078bbf5679e151fab0aa3aa71bc8f9607049aa66df32d6bb",
  "js/admin-perfil-inmobiliaria.mjs": "019e123a2e3bca9c769143b6e58c9bcf6aa2b5de21c629fdcad85a847de57853",
  "js/financiacion-proyecto.mjs": "efb7a5234f6d46c9d0e7da011dbcd27f6428f6ff43dcd9f524f23abb513b2c59",
  "js/paleta-cohortes.mjs": "f0bfdce03af9e9f113aef4d05292eafbbac2df10ed8526113dbfc0c0ef489e21",
  "js/panel-activo-admin.mjs": "1cc0025549809cb8e360bf7d5db43a98135beeadaeaa06b8cc85624e732ec0f5",
  "js/panel-activo-api.mjs": "2a6126db8d681feba8afd265d2e3f889b113e089069d738fcbeb25d9f17b0d88",
  "js/panel-activo-recorrido.mjs": "1c7755022f55a427b5c963e5342771eef851338bb204c1241de5d3cf79b432dd",
  "js/panel-activo.mjs": "6b319d60dd1bd2a3660580fd512be2a600fd5c0bc0f45695c4505ea925f7262c",
  "js/panel-inmobiliaria/canal.mjs": "5d80b56a0ebac27f9a86064c9df5534d532b6bbdaaf812ff6a0c966abe568299",
  "js/panel-inmobiliaria/ficha.mjs": "0546ceafb3730d4a631ab29342bb4a9d1af81de006b36c719e4a878946bdf3fc",
  "js/panel-inmobiliaria/galeria.mjs": "b85ce58304dc37871a054a9deb9aed7f00d31e754b1385db173bffc0673bab0e",
  "js/panel-inmobiliaria/index.mjs": "4d714c8075b9f48ec0338b1ffa42071ba4aa5ec98fd9ee71c917eb6d8add50db",
  "js/panel-inmobiliaria/pdf.mjs": "2fd23edc6a653273ef65d66d765b7c1780cc857668039c889e8b225a7aa61b8e",
  "js/panel-inmobiliaria/perfil.mjs": "72304b4ed946c05008593136088cb980c25e1c4ff2bbe2850ce5fbef7f4f6dfa",
  "js/panel-inmobiliaria/propiedades.mjs": "7ddb475b84d88a2c62184834b8449efbe5bc4d4116cf85df745a2cc41db517f0",
  "js/panel-inmobiliaria/tablero.mjs": "3b05b1cf151040a9eb97870515ec7cda3dbe17f19dc1a6ae0c9b5899639728ec",
  "js/panel-inmobiliaria/vista-pdf.mjs": "48e8bcc3421730f5de19c268e7ce9a6710a4ede3cef635661420d25552117878",
  "js/pdf-sur.mjs": "027fdf42b262a3cf1f03d794b1afde9cfed0df751e9e812956782e0e53042060",
  "js/qr-asignado.mjs": "4714332192c55069ce9cd0254c785c50c74b732dd95da5ca7c6564e26bea2ac4",
  "js/vendor/pdfjs.LICENSE.txt": "0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594",
  "js/vendor/pdfjs.mjs": "0d29c4871eff0b72f3896825f2673ddf7dfbccf815a7095a5d14f5aa68fab0e5",
  "js/vendor/pdfjs.worker.mjs": "7fc442c268d107d656755252cf38c422a88e825b7f0caaac6a5f58364dff4179",
  "js/vendor/qrcode.mjs": "9994a051c03acaae5e503ba87e1222c6d84399359c31df6cc0353e818a9f49b5"
};
const rutas = new Map(m.assets.map(f => [f.path, f]));
for (const [path, sha256] of Object.entries(cambios)) rutas.set(path, {path, sha256});
m.assets = [...rutas.values()];
if (m.version !== 1 || m.assets.length !== 1122 || m.runtime.length !== 28)
  throw Error("manifest_invalid");
const all = [...m.assets, ...m.runtime];
if (new Set(all.map(f => f.path)).size !== 1150) throw Error("duplicate_path");

for (const f of all) {
  if (typeof f.path !== "string" || f.path.startsWith("/") ||
      f.path.includes(String.fromCharCode(92)) ||
      f.path.split("/").some(x => x === ".." || x.startsWith(".")) ||
      !/^([a-f0-9]{64})$/.test(f.sha256))
    throw Error("path_invalid");
}

const data = [];
for (const f of all) {
  const b = await readFile(f.path);
  if (createHash("sha256").update(b).digest("hex") !== f.sha256)
    throw Error("source_changed:" + f.path);
  if (m.assets.includes(f)) {
    if (["docs", "tmp", "worker", "supabase", "scripts", "node_modules"].includes(f.path.split("/")[0]))
      throw Error("nonpublic_path");
    data.push([f.path, b]);
  }
}

await rm("dist", { recursive: true, force: true });
for (const [p, b] of data) {
  await mkdir(dirname("dist/" + p), { recursive: true });
  if (p === "js/brochure-proyecto.mjs") {
    // Sólo se exponen los dos campos de la firma pública que ya imprime este módulo.
    const firma = "export const identidadFolleto = Object.freeze({nombre: BROCHURE_V43.LEGAL_NOMBRE, matricula: BROCHURE_V43.LEGAL_MAT});";
    await writeFile("dist/" + p, Buffer.concat([b, Buffer.from("\n" + firma + "\n")]));
  } else {
    await writeFile("dist/" + p, b);
  }
}
console.log("PUBLIC_ASSETS_VERIFIED", data.length, "RUNTIME_VERIFIED", m.runtime.length);
