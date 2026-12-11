import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist");
const wasm = join(root, "node_modules", "@relate", "relate-wasm");
const vendor = join(output, "vendor", "relate");

await rm(output, { recursive: true, force: true });
await mkdir(vendor, { recursive: true });

for (const name of ["index.html", "src"]) {
  await cp(join(root, name), join(output, name), { recursive: true });
}
for (const name of ["styles.css", "assets"]) {
  try {
    await cp(join(root, name), join(output, name), { recursive: true });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
for (const name of ["relate.js", "relate_bg.wasm", "snippets"]) {
  await cp(join(wasm, name), join(vendor, name), { recursive: true });
}
await cp(join(root, "third-party", "relate-LICENSE"), join(vendor, "LICENSE"));
await writeFile(join(output, ".nojekyll"), "");
console.log("Static site with Relate WebAssembly built in dist/.");
