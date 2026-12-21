/**
 * Build public/data/stories.json from content/stories/*.md
 */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORIES_DIR = path.join(__dirname, "..", "content", "stories");
const OUT = path.join(__dirname, "..", "public", "data", "stories.json");

const LEVELS = new Set(["A1", "A2", "B1", "B2", "C1", "C2"]);

function parseFrontMatter(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new Error("Missing YAML front matter (---)");
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(line.trim());
    if (!kv) continue;
    const [, key, val] = kv;
    if (val.startsWith("[") && val.endsWith("]")) {
      meta[key] = val
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
        .filter(Boolean);
    } else if (val === "null" || val === "") meta[key] = null;
    else if (/^\d+$/.test(val)) meta[key] = Number(val);
    else meta[key] = val.replace(/^['"]|['"]$/g, "");
  }
  const body = m[2].trim();
  return { meta, body };
}

async function main() {
  const files = (await readdir(STORIES_DIR)).filter((f) => f.endsWith(".md")).sort();
  const stories = [];
  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const raw = await readFile(path.join(STORIES_DIR, file), "utf8");
    const { meta, body } = parseFrontMatter(raw);
    const level = String(meta.level || "B1").toUpperCase();
    if (!LEVELS.has(level)) throw new Error(`${file}: invalid level ${level}`);
    stories.push({
      slug,
      title: meta.title || slug,
      level,
      author: meta.author || null,
      source: meta.source || null,
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      cover: meta.cover || null,
      order: typeof meta.order === "number" ? meta.order : 999,
      text: body,
    });
  }
  stories.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ v: 1, stories }, null, 0));
  console.log(`Wrote ${OUT} (${stories.length} stories)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});