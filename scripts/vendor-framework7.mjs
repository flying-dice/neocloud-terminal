import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("../node_modules/framework7/", import.meta.url);
const target = new URL("../app/public/vendor/", import.meta.url);
await mkdir(target, { recursive: true });
for (const name of ["framework7-bundle.min.css", "framework7-bundle.min.js", "LICENSE"]) {
  await copyFile(new URL(name, source), new URL(name, target));
}
