import { readFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash } from "node:crypto";

const m = JSON.parse(await readFile("worker/miniweb-public-assets.json", "utf8"));
// Cambios de los recursos públicos del panel sobre la base verificada de miniwebs.
const cambios = {
  "js/burbuja-contacto.js": "dc89febc44f13a94a923a1a6b8e26365ea1ff5c1e585c6261de40e5810e6d6c5",
  "assets/recorridos/comarca/seccion-comarca.mjs": "cf27e34ef5be1ea53fe89dd02dd764102a85ab4a03cdef25104a6a9cb9568072",
  "assets/recorridos/comarca/seccion-comarca.css": "2cb91810c10cefbc803e2973af54c178168c06c94b9a000789345014d6059c38",
  "propiedad.html": "ffeca67ca6e0a644ae230f0f463232e800a02655470de67ba41242dcbfa62702",
  "assets/recorridos/comarca/comarca-portada-360.jpg": "ad8709f77a4903c0f7625f792e7410f3933e8b58b9f50a49b4bb1d889c23fa98",
  "assets/recorridos/comarca/comarca-portada-360-movil.jpg": "98d4c9a45544b24b19d729f5a0a751b133c1ff0cbe916378dc7d43939927058b",
  "proyectos.html": "84e7ca3dd6b9f86ad94bccf4304fece4203bcd3d0390f3c4e5e2f29bc7623a06",
  "propiedades.html": "a430e00cb97c673f7e3354d328f6c93d032d628625b7a093e669e50f9d48f12b",
  "servicios.html": "4130f740cc0ff5121a049e4de167d18bfd2b8903003a13e263ae78f82483562d",
  "assets/servicios/cipreses-andinos-360.webp": "1a37925b8d48fb98edb2134d9f325e8d497449b66c67cf7af720fb9617233ff4",
  "assets/servicios/cipreses-andinos-cenital.webp": "d973987271db766df716a31c276e4d9f1a0ee25fc8abae117e40f83b84a8e813",
  "assets/servicios/cipreses-andinos-consulta.jpg": "050a330331e30db76c09a7f549e42028bfe80c1c1f352b38c556b31a0f901973",
  "assets/servicios/cipreses-andinos-cotizacion-inmobiliaria.jpg": "cdf022243f43e05aff3b698ebd25422240a00fb650c463dd689c71061ca0d405",
  "assets/servicios/cipreses-andinos-galeria.jpg": "db277251175f3c9cb854ba02c7410ec87bf8fac999bad2e9c0ca88f4409b7e63",
  "assets/servicios/cipreses-andinos-lote.jpg": "b3aa61479c30227517034c3a1840952740e45a0aafeaf4df2ec69c7ff1aa64c9",
  "assets/servicios/cipreses-andinos-m901-lote-033-pagina-1.jpg": "3020114b6132d3b3151296206745db89bb68401dff903822d9d781e73f83632c",
  "assets/servicios/cipreses-andinos-m901-lote-033-pagina-2.jpg": "73cee71224f17f2de2dc43b961d80f0421ccdfcb78bce104409807b4ecc07549",
  "assets/servicios/cipreses-andinos-m901-lote-033-pagina-3.jpg": "7d09252979cf9048f3a8952dd5609f5544b42c74ce33700f990a6467afb8a069",
  "assets/servicios/cipreses-andinos-plano.jpg": "6ce68009c04e93c1ac8ab50de600c82fa1b10449bd1769134f49e3acabede627",
  "assets/servicios/cipreses-andinos-portada.jpg": "564e3d6d383211d022ce0969b463f0582da3a8c25abe960ccb2bb11c1978967f",
  "assets/servicios/cipreses-andinos-tramo.jpg": "ff3417c0dc1bc926d8247f918ce9757b17b63bae1f01c9c479797857c34cddd6",
  "assets/servicios/dron-bosque.jpg": "fab2b1d125c8fbc5f85283c5f55483edb913c79bcef7bb9377c27003515a661b",
  "assets/servicios/montserrat.css": "f0c27cabf5d987a60fdbf1eb3d21af216ba5f91dc44d318f8cefb6690d7d2d94",
  "index.html": "f35c8cdc06e1c18d06db4f222fe03503bc5f668585f79bdcd07eed31b91ac53d",
  "admin/informe-canal.html": "59dd551c8d6ebf61d30659f25731936ff6dcf04de36173f1fa0595a0186e4589",
  "js/informe-canal-pasivo.mjs": "5cad739814a650b047495991cc5e6348ed47a60f66dc385bcb68ad6bfe02d022",
  "css/informe-canal-pasivo.css": "878b978f73a35b974ed32c2d9089c2c905eb18434891a2e672a498bc29e58c9d",
  "colaboradores/propietario.html": "b085e9b3086edc1bc97f355ffb45b247b1795f89ece19df3320eefb81618d9b8",
  "colaboradores/desarrollador.html": "c4a9bf4b08b59ce9b94ee503f8781de127acb14fc32d4b0307e1879bcadd3d1a",
  "colaboradores/login.html": "c9b0f2d80d157f56ff21bcac63fc1b42373c8370ddf893f1895688bd3bdfdeef",
  "js/acceso-colaborador.mjs": "52439bfaef8d35ec30d5b77e04238bd04f325c5422ca8167ef7708e3663e5e1b",
  "js/panel-inmobiliaria-inicio.mjs": "7a3025b952f5b8bd77095a436741470521db82bc3fc5cfd51e6d39d04eb0f386",
  "admin/usuarios.html": "8c04eefd0276ae1a8226a73f5a03f2097e39b890b584f47410ac08676c4ba64b",
  "admin/crm.html": "e486b56b53cac89f8a3631cef7437a946b6ea213807254876b778673f54e21e6",
  "admin/nuevo-canal.html": "4e1f308256792193dc44c86c50ea27e81a297a1b5da05bf5ee910a8f60cb629a",
  "admin/sw.js": "25b2976e5e23f774e122ee8680ec78c6f4aea44af9db0725ef57cb973a296e97",
  "colaboradores/index.html": "b68ad0e697969d849e151dbc8695fcce267c0717a8d68abde3eb39164ae5ded8",
  "colaboradores/sw.js": "968d07daf4e46d8b01069e52397eea1df4e49235ceae92132888ddab5a723ea4",
  "js/miniweb-selector.mjs": "1fe53d33b91c95194078c007f3ff68324ca5a08857c562b5ddf65776a1e1286c",
  "js/miniweb.mjs": "8e502ef55421e25bbc68f07dc8f1e9ac3237f5a82d29015ad9495f70a9ba642f",
  "css/panel-activo.css": "8235f7c6210c1417adbe55d8582e83ab4a2f72a3bdf12184cb93304567d7abaa",
  "css/panel-inmobiliaria.css": "ad8f7a9a424e65eb078bbf5679e151fab0aa3aa71bc8f9607049aa66df32d6bb",
  "js/admin-perfil-inmobiliaria.mjs": "019e123a2e3bca9c769143b6e58c9bcf6aa2b5de21c629fdcad85a847de57853",
  "js/financiacion-proyecto.mjs": "efb7a5234f6d46c9d0e7da011dbcd27f6428f6ff43dcd9f524f23abb513b2c59",
  "js/paleta-cohortes.mjs": "f0bfdce03af9e9f113aef4d05292eafbbac2df10ed8526113dbfc0c0ef489e21",
  "js/panel-activo-admin.mjs": "78ac9c92f72a99db6d2a54d1af8c505a3267c6f6c972e11b5e71b0208fa24b0f",
  "js/panel-activo-api.mjs": "823f59e82630bfa6afde22c49d3cee366c0c17f2c665b6240a4fc2f64c0ed819",
  "js/panel-activo-recorrido.mjs": "1c7755022f55a427b5c963e5342771eef851338bb204c1241de5d3cf79b432dd",
  "js/panel-activo.mjs": "949b34f49a9ef9f2f5c1ae9fe2d3a86038e3fbd8546db3762bd20b5bab8f14f1",
  "js/panel-inmobiliaria/canal.mjs": "5d80b56a0ebac27f9a86064c9df5534d532b6bbdaaf812ff6a0c966abe568299",
  "js/panel-inmobiliaria/ficha.mjs": "0546ceafb3730d4a631ab29342bb4a9d1af81de006b36c719e4a878946bdf3fc",
  "js/panel-inmobiliaria/galeria.mjs": "b85ce58304dc37871a054a9deb9aed7f00d31e754b1385db173bffc0673bab0e",
  "js/panel-inmobiliaria/index.mjs": "da7c917428723e246a80b9db5e2fa3d1f0e44a60be42a060f0e7a643be72cc0b",
  "js/panel-inmobiliaria/pdf.mjs": "2fd23edc6a653273ef65d66d765b7c1780cc857668039c889e8b225a7aa61b8e",
  "js/panel-inmobiliaria/perfil.mjs": "72304b4ed946c05008593136088cb980c25e1c4ff2bbe2850ce5fbef7f4f6dfa",
  "js/panel-inmobiliaria/propiedades.mjs": "7ddb475b84d88a2c62184834b8449efbe5bc4d4116cf85df745a2cc41db517f0",
  "js/panel-inmobiliaria/tablero.mjs": "ba5a293c114a320c2192d41ce26e4f9c296db5526a9da5b6b7c226401a7fd660",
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
// El observador delega en el Worker original. Conservar todas sus huellas.
const config = m.runtime.find(f => f.path === "wrangler.toml");
if (config?.sha256 !== "2be3f9bc026fb6dbcb1bb74033cdddbc5be62efa41ebd33e728d63e4b3bec097") throw Error("runtime_base_changed");
config.sha256 = "f4b1064dda36e318fa6fa95d4bb11a6e344b422be60871890c7f1549a1c7b6de";
m.runtime.push({path:"worker/visualizaciones-proyecto.mjs", sha256:"3189333e1c775c9fc445953cc435ff06d8bfdcf1c33d3a2b4902acb2217305a8"});
if (m.version !== 1 || m.assets.length !== 1139 || m.runtime.length !== 29)
  throw Error("manifest_invalid");
const all = [...m.assets, ...m.runtime];
if (new Set(all.map(f => f.path)).size !== 1168) throw Error("duplicate_path");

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
