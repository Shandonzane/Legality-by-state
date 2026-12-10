// Validates every data/states/*.json file and rebuilds data/index.json.
// Usage: node scripts/build-index.mjs          (validate + write index)
//        node scripts/build-index.mjs --check  (validate only; exits 1 on errors)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "data", "states");
const checkOnly = process.argv.includes("--check");

const STATUSES = ["recreational", "medical", "limited", "illegal"];
const REQUIRED = ["code", "name", "status", "decriminalized", "headline", "summary", "lastVerified", "glance", "sections", "laws", "history"];
const errors = [];
const states = [];

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  let s;
  try { s = JSON.parse(readFileSync(join(dir, file), "utf8")); }
  catch (e) { errors.push(`${file}: invalid JSON – ${e.message}`); continue; }
  const where = (m) => errors.push(`${file}: ${m}`);
  for (const k of REQUIRED) if (s[k] === undefined) where(`missing "${k}"`);
  if (file !== `${s.code}.json`) where(`file name should be ${s.code}.json`);
  if (!STATUSES.includes(s.status)) where(`status must be one of ${STATUSES.join(", ")}`);
  if (typeof s.decriminalized !== "boolean") where(`"decriminalized" must be true or false`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.lastVerified || "")) where(`"lastVerified" must be YYYY-MM-DD`);
  (s.laws || []).forEach((l, i) => {
    if (!l.name || !l.citation || !/^https?:\/\//.test(l.url || "")) where(`laws[${i}] needs name, citation and an http(s) url`);
  });
  (s.history || []).forEach((h, i) => {
    if (!h.title || !/^\d{4}/.test(String(h.date))) where(`history[${i}] needs a title and a date starting with a year`);
  });
  (s.sections || []).forEach((sec, i) => {
    if (!sec.title || !Array.isArray(sec.items) || !sec.items.length) where(`sections[${i}] needs a title and items`);
  });
  const HEMP = ["banned", "licensed", "regulated", "unclear", "none"];
  if (s.thc) {
    if (!s.thc.concentrates) where(`"thc.concentrates" is required when "thc" is present`);
    if (!s.thc.hemp || !HEMP.includes(s.thc.hemp.status)) where(`"thc.hemp.status" must be one of ${HEMP.join(", ")}`);
  }
  const year = String(s.lastVerified || "").slice(0, 4);
  const recent = (s.history || []).filter((h) => String(h.date).startsWith(year) && h.type !== "pending").length;
  const pending = (s.history || []).some((h) => h.type === "pending");
  states.push({ code: s.code, name: s.name, status: s.status, decriminalized: s.decriminalized, headline: s.headline,
    lastVerified: s.lastVerified, hemp: s.thc ? s.thc.hemp.status : null, changesThisYear: recent, pending });
}

if (states.length !== 51) errors.push(`expected 51 jurisdictions (50 states + DC), found ${states.length}`);

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s):\n  ` + errors.join("\n  "));
  process.exit(1);
}

states.sort((a, b) => a.name.localeCompare(b.name));
const updated = states.map((s) => s.lastVerified).sort().pop();
if (!checkOnly) {
  writeFileSync(join(root, "data", "index.json"), JSON.stringify({ updated, states }, null, 1) + "\n");
  console.log(`✓ Wrote data/index.json (${states.length} jurisdictions, updated ${updated})`);
} else {
  console.log(`✓ ${states.length} state files are valid`);
}
