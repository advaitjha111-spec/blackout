import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const assets = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== "sw.js" && f.name !== "demo.mp4")
  .map((f) => (f.parentPath + "/" + f.name).replaceAll("\\", "/").slice(5))
  .sort();
const hash = createHash("sha256");
const template = readFileSync("tools/sw.template", "utf8");
hash.update(template);
for (const file of assets)
  hash.update(file).update(readFileSync("dist/" + file));
const version = hash.digest("hex").slice(0, 12);
writeFileSync(
  "dist/sw.js",
  "const files=" +
    JSON.stringify(assets) +
    ", version='bo-" +
    version +
    "'\n" +
    template,
);
