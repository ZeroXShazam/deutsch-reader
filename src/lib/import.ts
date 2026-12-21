import JSZip from "jszip";

export async function readTextFile(file: File): Promise<string> {
  return file.text();
}

export async function readEpub(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const items = Object.keys(zip.files).filter(
    (p) => /\.(xhtml|html|htm)$/i.test(p) && !p.includes("nav")
  );
  const chunks: string[] = [];
  for (const path of items.sort()) {
    const xml = await zip.file(path)!.async("string");
    const doc = new DOMParser().parseFromString(xml, "text/html");
    doc.querySelectorAll("script, style").forEach((n) => n.remove());
    const t = doc.body?.textContent?.replace(/\s+/g, " ").trim();
    if (t) chunks.push(t);
  }
  return chunks.join("\n\n");
}

/** Fetch article text; may fail on CORS for arbitrary URLs. */
export async function fetchUrlText(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("Could not fetch URL (blocked by CORS). Paste the text instead.");
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get("content-type") || "";
  const raw = await res.text();
  if (ct.includes("html")) {
    const doc = new DOMParser().parseFromString(raw, "text/html");
    doc.querySelectorAll("script, style, nav, header, footer").forEach((n) => n.remove());
    const article = doc.querySelector("article") ?? doc.body;
    return article?.textContent?.replace(/\s+/g, " ").trim() || "";
  }
  return raw;
}

export function titleFromText(text: string, fallback: string): string {
  const line = text.split(/\n/)[0]?.trim().slice(0, 80);
  return line || fallback;
}