import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { chromium } from "@playwright/test";

const [sourceArgument, outputArgument] = process.argv.slice(2);
if (!sourceArgument || !outputArgument) throw new Error("Supply the verified V2 export and an empty output folder under .supabase-local.");
const owned = await realpath(".supabase-local");
const source = await realpath(sourceArgument);
const output = resolve(outputArgument);
if (!source.startsWith(owned + sep) || !output.startsWith(owned + sep) || await realpath(dirname(output)) !== dirname(output)) {
  throw new Error("Use isolated .supabase-local input and output folders.");
}
await mkdir(output);

const runtime = "tour-BI5FjodD.js";
const profiles = [{ name: "wide", width: 768, height: 448 }, { name: "portrait", width: 384, height: 640 }];
const count = 121;
const exportManifest = JSON.parse(await readFile(join(source, "V2-EXPORT.json"), "utf8"));
const assets = new Map();
for (const name of [runtime, "three.module-erFUsa1Z.js", "rolldown-runtime-hePW80VL.js"]) {
  await load(`src/hero-runtime/${name}`, `/runtime/${name}`, "text/javascript");
}
for (const name of ["floor-arm", "floor-Diffuse", "floor-nor_gl", "metal-Diffuse", "metal-nor_gl", "qwantani_dusk_2_puresky", "wall-Diffuse"]) {
  await load(`public/tour/${name}.webp`, `/tour/${name}.webp`, "image/webp");
}
const server = createServer((req, res) => {
  if (req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html" }).end('<!doctype html><style>html,body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>');
    return;
  }
  const asset = assets.get(req.url);
  if (!asset) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": asset.type }).end(asset.data);
});
await new Promise((accept, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", accept); });
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const manifest = { browser: browser.version(), camera: { from: 0, to: 1, count }, profiles: [], sources: {} };
  for (const [name, { data }] of assets) manifest.sources[name] = digest(data);
  for (const profile of profiles) {
    await mkdir(join(output, profile.name));
    const page = await browser.newPage({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: 1 });
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    try {
      await page.goto(origin);
      const renderer = await page.evaluate(async (moduleUrl) => {
        const { createTour } = await import(moduleUrl);
        const canvas = document.querySelector("canvas");
        const scene = await createTour(canvas);
        const gl = canvas.getContext("webgl2");
        if (!gl) throw new Error("Offline WebGL renderer could not start.");
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        window.renderBay04 = (progress) => {
          scene.draw(progress);
          gl.finish();
          if (gl.isContextLost()) throw new Error("Offline WebGL context lost.");
          return canvas.toDataURL("image/png").split(",")[1];
        };
        window.disposeBay04 = () => scene.dispose();
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "WebGL2";
      }, `/runtime/${runtime}`);
      const frames = [];
      for (let index = 0; index < count; index++) {
        const position = index / (count - 1);
        const frame = Buffer.from(await page.evaluate((p) => window.renderBay04(p), position), "base64");
        const name = `${String(index).padStart(3, "0")}.png`;
        const sha256 = digest(frame);
        if (frame.length < 1024 || frames.at(-1)?.sha256 === sha256) throw new Error(`Empty or duplicate ${profile.name} frame ${index}.`);
        await writeFile(join(output, profile.name, name), frame, { flag: "wx" });
        frames.push({ name, position, sha256 });
        if (index % 20 === 0) console.log(`${profile.name} ${index + 1}/${count}`);
      }
      await page.evaluate(() => window.disposeBay04());
      manifest.profiles.push({ ...profile, renderer, frames });
      await writeFile(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    } finally { await page.close(); }
  }
} finally {
  await browser.close();
  server.close();
}

function digest(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
async function load(file, pathname, type) {
  const local = join(source, file);
  if (await realpath(local) !== local) throw new Error(`Linked renderer input: ${file}`);
  const data = await readFile(local);
  if (digest(data) !== exportManifest.sha256[file]) throw new Error(`Renderer input checksum changed: ${file}`);
  assets.set(pathname, { data, type });
}
