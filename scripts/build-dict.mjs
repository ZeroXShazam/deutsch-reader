/**
 * Stream-process Kaikki German Wiktionary JSONL into a compact lookup JSON.
 * Usage: node scripts/build-dict.mjs [path-to.jsonl]
 * Default downloads to scripts/data/kaikki-de.jsonl if missing (large ~1GB).
 */
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import { gzipSync } from "node:zlib";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const OUT_PATH = path.join(__dirname, "..", "public", "data", "dict.json");
const KAIKKI_URL =
  "https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl";

const SEPARABLE_PREFIXES = new Set([
  "ab", "an", "auf", "aus", "bei", "da", "dabei", "dar", "ein", "fest", "fort", "her",
  "hin", "los", "mit", "nach", "statt", "teil", "um", "unter", "ver", "vor", "weg",
  "weiter", "wieder", "zu", "zurück", "zusammen",
]);

/** @type {Record<string, object>} */
const forms = {};

function norm(w) {
  return w
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .trim();
}

function displayLemma(word) {
  return word; // keep umlauts in output
}

function pickGender(entry) {
  for (const s of entry.senses || []) {
    for (const t of s.glosses || []) {
      const m = /^(\{?)(m|f|n|m\-f|n\-only)(\}?)\b/i.exec(t);
      if (m) return m[2].toLowerCase().replace("-only", "");
    }
  }
  for (const h of entry.head_templates || []) {
    if (h.name === "de-noun" && h.args) {
      const g = h.args["1"] || h.args.g;
      if (g === "m" || g === "f" || g === "n") return g;
    }
  }
  const head = entry.word || "";
  if (/^(der|die|das)\s+/i.test(head)) {
    if (/^der/i.test(head)) return "m";
    if (/^die/i.test(head)) return "f";
    if (/^das/i.test(head)) return "n";
  }
  return null;
}

function pickArticle(gender) {
  if (gender === "m") return "der";
  if (gender === "f") return "die";
  if (gender === "n") return "das";
  return null;
}

function pickPlural(entry) {
  for (const f of entry.forms || []) {
    if (f.tags?.includes("plural") && f.form) return f.form;
  }
  for (const h of entry.head_templates || []) {
    if (h.name === "de-noun" && h.args?.["2"]) return h.args["2"];
  }
  return null;
}

function verbParts(entry, lemma) {
  const inf = lemma;
  let pret = null;
  let perf = null;
  for (const f of entry.forms || []) {
    const tags = f.tags || [];
    if (tags.includes("past") && !tags.includes("participle") && f.form) pret = f.form;
    if (tags.includes("participle") && tags.includes("perfect") && f.form)
      perf = f.form;
  }
  if (!pret || !perf) {
    for (const h of entry.head_templates || []) {
      if (h.name?.startsWith("de-verb") && h.args) {
        if (!pret && h.args["2"]) pret = h.args["2"];
        if (!perf && h.args["3"]) perf = h.args["3"];
      }
    }
  }
  const aux =
    (entry.forms || []).find(
      (f) =>
        f.tags?.includes("participle") &&
        f.tags?.includes("perfect") &&
        f.tags?.includes("auxiliary")
    )?.form || "haben";
  const part = perf || "—";
  const perfPhrase = part.startsWith("ge") ? `ist ${part}` : `${aux} ${part}`;
  return [inf, pret || "—", perfPhrase];
}

function isSeparableVerb(entry) {
  for (const h of entry.head_templates || []) {
    if (h.name === "de-verb" && h.args?.["3"] === "sep") return true;
  }
  for (const f of entry.forms || []) {
    if (f.tags?.includes("separable")) return true;
  }
  const w = entry.word || "";
  for (const p of SEPARABLE_PREFIXES) {
    if (w.toLowerCase().startsWith(p) && w.length > p.length) return true;
  }
  return false;
}

function addForm(surface, data) {
  const key = norm(surface);
  if (!key || key.length < 2) return;
  const existing = forms[key];
  if (!existing) {
    forms[key] = data;
    return;
  }
  // prefer noun/verb over other
  const rank = { n: 3, v: 2, a: 1, o: 0 };
  if ((rank[data.t] ?? 0) > (rank[existing.t] ?? 0)) forms[key] = data;
}

function processEntry(entry) {
  if (entry.lang_code !== "de" && entry.lang !== "German") return;
  const pos = entry.pos;
  const lemma = (entry.word || "").replace(/^(der|die|das)\s+/i, "");
  if (!lemma) return;

  if (pos === "noun") {
    const g = pickGender(entry);
    const art = pickArticle(g);
    const pl = pickPlural(entry);
    const data = {
      t: "n",
      l: displayLemma(lemma),
      a: art,
      pl: pl || undefined,
      g: g || undefined,
    };
    addForm(lemma, data);
    for (const f of entry.forms || []) {
      if (f.form) addForm(f.form.replace(/^(der|die|das)\s+/i, ""), data);
    }
    if (art) addForm(`${art} ${lemma}`, data);
  } else if (pos === "verb") {
    const sep = isSeparableVerb(entry);
    const parts = verbParts(entry, lemma);
    const data = { t: "v", l: lemma, p: parts, sep: sep || undefined };
    addForm(lemma, data);
    for (const f of entry.forms || []) {
      if (f.form) addForm(f.form, data);
    }
    if (sep) {
      for (const p of SEPARABLE_PREFIXES) {
        if (lemma.toLowerCase().startsWith(p)) {
          const stem = lemma.slice(p.length);
          if (stem) addForm(stem, { ...data, sp: p });
        }
      }
    }
  } else if (pos === "adj" || pos === "adv") {
    const data = { t: pos === "adj" ? "a" : "o", l: lemma };
    addForm(lemma, data);
    for (const f of entry.forms || []) {
      if (f.form) addForm(f.form, data);
    }
  }
}

async function ensureInput(argPath) {
  mkdirSync(DATA_DIR, { recursive: true });
  if (argPath && existsSync(argPath)) return argPath;
  const cached = path.join(DATA_DIR, "kaikki-de.jsonl");
  if (existsSync(cached)) return cached;
  console.log("Downloading Kaikki German dictionary (~1GB)…");
  execSync(`curl -L --fail -o "${cached}" "${KAIKKI_URL}"`, { stdio: "inherit" });
  return cached;
}

async function main() {
  const input = await ensureInput(process.argv[2]);
  mkdirSync(path.dirname(OUT_PATH), { recursive: true });

  const rl = createInterface({
    input: input.endsWith(".gz")
      ? createReadStream(input).pipe(createGunzip())
      : createReadStream(input, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  let lines = 0;
  for await (const line of rl) {
    if (!line.trim()) continue;
    lines++;
    try {
      processEntry(JSON.parse(line));
    } catch {
      /* skip bad lines */
    }
    if (lines % 500000 === 0) console.log(`Processed ${lines} lines…`);
  }

  console.log(`Total lines: ${lines}, forms: ${Object.keys(forms).length}`);
  const out = JSON.stringify({ v: 1, forms });
  await pipeline(
    async function* () {
      yield out;
    },
    createWriteStream(OUT_PATH)
  );
  const gzPath = OUT_PATH + ".gz";
  const gz = gzipSync(readFileSync(OUT_PATH));
  await pipeline(
    async function* () {
      yield gz;
    },
    createWriteStream(gzPath)
  );
  console.log(
    `Wrote ${OUT_PATH} (${(out.length / 1e6).toFixed(1)} MB), ${gzPath} (${(gz.length / 1e6).toFixed(1)} MB)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});