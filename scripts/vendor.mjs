// Copies a built, formatted copy into another project, for use before the
// package is on npm: node scripts/vendor.mjs ../site/components/lib
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { format } from "prettier";

const to = process.argv[2] && resolve(process.argv[2]);
if (!to) throw new Error("Say where: node scripts/vendor.mjs <folder>");
const root = new URL("..", import.meta.url).pathname;
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const note = `// glyphcharts ${version}, copied by scripts/vendor.mjs in the glyphcharts repo. Don't edit: change it there, or import "glyphcharts" once it is on npm.\n`;

mkdirSync(to, { recursive: true });
// Only what this script wrote before
for (const f of readdirSync(to))
  if (/^glyphcharts\.(js|d\.ts)$|^types$/.test(f)) rmSync(join(to, f), { recursive: true });

const out = await build({
  entryPoints: [join(root, "src/index.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  write: false,
  charset: "utf8",
  legalComments: "none",
});
const pretty = (text, parser) => format(text, { parser, printWidth: 100 });
writeFileSync(join(to, "glyphcharts.js"), note + (await pretty(out.outputFiles[0].text, "babel")));

const copy = (from, dest) => {
  mkdirSync(dest, { recursive: true });
  return Promise.all(
    readdirSync(from, { withFileTypes: true }).map(async (f) => {
      if (f.isDirectory())
        return f.name === "cli" ? undefined : copy(join(from, f.name), join(dest, f.name));
      if (!f.name.endsWith(".d.ts") || /^react|table\.d\.ts$/.test(f.name)) return;
      const text = readFileSync(join(from, f.name), "utf8")
        .replace(/(from ")([^"]+)\.ts"/g, '$1$2"')
        .replace(/(from "[^"]+)\.js"/g, '$1"');
      writeFileSync(join(dest, f.name), await pretty(text, "typescript"));
    }),
  );
};
await copy(join(root, "dist"), join(to, "types"));
writeFileSync(join(to, "glyphcharts.d.ts"), `${note}export * from "./types/index";\n`);
for (const weight of [400, 700])
  cpSync(
    join(root, `font/glyphcharts-mono-${weight}.woff2`),
    join(to, `glyphcharts-mono-${weight}.woff2`),
  );
cpSync(join(root, "font/OFL.txt"), join(to, "OFL.txt"));
console.log(`glyphcharts ${version} is in ${to}`);
