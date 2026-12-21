const memoryCache = new Map<string, string>();

export async function translatePhrase(de: string, targetLang = "en"): Promise<string> {
  const key = `${de}|${targetLang}`;
  if (memoryCache.has(key)) return memoryCache.get(key)!;
  const q = encodeURIComponent(de.trim());
  const langpair = `de|${targetLang}`;
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${q}&langpair=${langpair}`
    );
    if (!res.ok) throw new Error("translate failed");
    const data = (await res.json()) as {
      responseData?: { translatedText?: string };
    };
    const t = data.responseData?.translatedText?.trim() || "";
    if (t) memoryCache.set(key, t);
    return t;
  } catch {
    return "";
  }
}