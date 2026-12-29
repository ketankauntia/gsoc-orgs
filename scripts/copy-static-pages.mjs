import fs from "node:fs";
import path from "node:path";

// Runs after `opennextjs-cloudflare build`. Pages copied into the static assets are served by
// Cloudflare without running the Worker, so they cost no daily requests and no CPU time.
// Only pages that change with a deploy belong here: a copied page ignores `revalidate` and
// revalidatePath until the next build.
const root = process.cwd();
const source = path.join(root, ".next", "server", "app");
const target = path.join(root, ".open-next", "assets");

const { pages: PAGES, folders: FOLDERS } = JSON.parse(fs.readFileSync(path.join(root, "lib", "static-pages.json"), "utf8"));

// Cache entries by page. A copied page never reads its entry, so it is dropped here instead of
// being uploaded to R2 on every deploy.
const cacheRoot = path.join(root, ".open-next", "cache");
const cacheEntries = new Map();
for (const file of fs.existsSync(cacheRoot) ? fs.readdirSync(cacheRoot, { recursive: true }) : []) {
  const match = /^[^/]+\/route-cache\/APP_PAGE\/[^/]+\/\$\/(.+)\.cache$/.exec(file.replaceAll("\\", "/"));
  if (match) cacheEntries.set(match[1], path.join(cacheRoot, file));
}
let dropped = 0;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(target)) fail("Missing .open-next/assets. Run `opennextjs-cloudflare build` first.");

function copy(from, to) {
  const output = path.join(target, to);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.copyFileSync(path.join(source, from), output);
  const entry = to.endsWith(".html") && cacheEntries.get(to.slice(0, -5));
  if (entry) { fs.rmSync(entry); dropped++; }
}

/** False for prerendered redirects and not-found pages, which need their status from the Worker. */
function isOk(page) {
  const meta = path.join(source, `${page}.meta`);
  const status = fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, "utf8")).status : undefined;
  return status === undefined || status === 200;
}

for (const page of PAGES) {
  if (!fs.existsSync(path.join(source, `${page}.html`)) || !isOk(page)) {
    fail(`/${page} was not prerendered, so every visit would run the Worker. Check that it reads no request data.`);
  }
  copy(`${page}.html`, `${page}.html`);
}

let copied = PAGES.length;
let skipped = 0;
for (const folder of FOLDERS) {
  for (const file of fs.readdirSync(path.join(source, folder))) {
    if (!file.endsWith(".html")) continue;
    const page = file.slice(0, -5);
    // Names that need URL encoding stay on the Worker.
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(page) || !isOk(`${folder}/${page}`)) { skipped++; continue; }
    copy(`${folder}/${file}`, `${folder}/${file}`);
    copied++;
  }
}

const data = path.join("organizations", "directory.json");
if (!fs.existsSync(path.join(source, `${data}.body`))) fail("/organizations/directory.json was not prerendered.");
copy(`${data}.body`, data);

console.log(`Copied ${copied} pages to static assets (${skipped} left to the Worker, ${dropped} cache entries dropped).`);
