// Puts the web-ifc wasm, the Fragments worker and the people of the third person view next to the page.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
mkdirSync("public/pessoas", { recursive: true }); mkdirSync("public/draco", { recursive: true });
for (const f of ["draco_decoder.wasm", "draco_wasm_wrapper.js"]) copyFileSync(`node_modules/three/examples/jsm/libs/draco/gltf/${f}`, `public/draco/${f}`); // compressed 3D tiles of the city
copyFileSync("node_modules/web-ifc/web-ifc.wasm", "public/web-ifc.wasm");
copyFileSync("node_modules/@thatopen/fragments/dist/Worker/worker.mjs", "public/fragments-worker.js");
for (const f of readdirSync("src/lib/visit/people")) if (f.endsWith(".bin")) copyFileSync(`src/lib/visit/people/${f}`, `public/pessoas/${f === "tv.bin" ? "tv.mp4" : f}`);
console.log("assets ok");
