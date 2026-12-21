/**
 * Shared verb principal-parts logic (used by build-dict.mjs and tests).
 */

export function parseDeVerbExpansion(expansion) {
  if (!expansion) return {};
  const pret = /past tense ([^,]+)/i.exec(expansion)?.[1]?.trim();
  const part = /past participle ([^,]+)/i.exec(expansion)?.[1]?.trim();
  let aux = /auxiliary ([^),.]+(?: or [^),.\]]+)?)/i.exec(expansion)?.[1]?.trim();
  if (aux?.includes(" or ")) {
    aux = aux.split(" or ").map((s) => s.trim());
  } else if (aux) {
    aux = [aux];
  }
  return { pret, part, aux };
}

export function parseDeVerbArg(arg) {
  if (!arg) return {};
  const m = /^[^<]*<([^>]+)>/.exec(arg) || /^([^<]+)<([^>]+)>/.exec(arg);
  if (!m) return {};
  const inner = m[m.length - 1];
  const segments = inner.split(".");
  const pret = segments[0]?.split(",")[0]?.trim();
  const part = segments[0]?.split(",")[1]?.trim() || segments[1]?.trim();
  const auxSeg = segments.find((s) => /haben|sein/i.test(s));
  const aux = auxSeg
    ? auxSeg
        .split(/[,:]/)
        .filter((x) => /haben|sein/i.test(x))
        .map((x) => (x.includes("sein") ? "sein" : "haben"))
    : undefined;
  return { pret, part, aux };
}

export function pickPreteriteIndicative(entry) {
  const candidates = [];
  for (const f of entry.forms || []) {
    if (!f.form) continue;
    const tags = f.tags || [];
    if (tags.includes("subjunctive")) continue;
    if (tags.includes("conditional")) continue;
    if (tags.includes("imperative")) continue;
    if (tags.includes("participle")) continue;
    if (tags.includes("infinitive")) continue;
    if (!tags.includes("past") && !tags.includes("preterite")) continue;
    const score =
      (tags.includes("indicative") ? 4 : 0) +
      (tags.includes("third-person") ? 2 : 0) +
      (tags.includes("singular") ? 2 : 0) +
      (tags.includes("past") ? 1 : 0);
    candidates.push({ form: f.form, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length) return candidates[0].form;
  return null;
}

export function pickPartizipII(entry) {
  for (const f of entry.forms || []) {
    const tags = f.tags || [];
    if (!f.form) continue;
    if (tags.includes("auxiliary")) continue;
    if (tags.includes("present") && tags.includes("participle")) continue;
    if (tags.includes("participle") && (tags.includes("past") || tags.includes("perfect"))) {
      return f.form;
    }
  }
  return null;
}

export function pickAuxiliary(entry, partizip) {
  const auxForms = [];
  for (const f of entry.forms || []) {
    if (!f.form) continue;
    if (!(f.tags || []).includes("auxiliary")) continue;
    const ff = f.form.toLowerCase();
    if (ff.includes("haben")) auxForms.push("haben");
    if (ff.includes("sein")) auxForms.push("sein");
    if (ff === "haben" || ff === "sein") auxForms.push(ff);
  }
  const head = entry.head_templates || [];
  for (const h of head) {
    if (h.name === "de-verb" && h.expansion) {
      const { aux } = parseDeVerbExpansion(h.expansion);
      if (Array.isArray(aux)) auxForms.push(...aux);
      else if (aux) auxForms.push(aux);
    }
    if (h.name === "de-verb" && h.args?.["1"]) {
      const { aux } = parseDeVerbArg(h.args["1"]);
      if (aux) auxForms.push(...aux);
    }
  }
  const set = [...new Set(auxForms.map((a) => (a.includes("sein") ? "sein" : a.includes("haben") ? "haben" : a)))];
  if (set.length === 1) return set[0];
  if (set.includes("sein") && set.includes("haben")) {
    const lemma = (entry.word || "").toLowerCase();
    const seinLemma =
      /^(gehen|kommen|fahren|laufen|fliegen|bleiben|sein|werden|sterben|fallen|steigen|reisen|wandern|schwimmen|springen|zurueckkommen|zurückkommen|aufstehen|abfahren|ankommen|einsteigen|aussteigen|weggehen|mitkommen|vorkommen|nachkommen|durcheinander|umfallen)/.test(
        lemma
      ) ||
      (partizip && !partizip.startsWith("ge") && lemma.includes("stehen"));
    return seinLemma ? "sein" : "haben";
  }
  return set[0] || "haben";
}

export function buildVerbParts(entry, lemma) {
  const head = entry.head_templates?.find((h) => h.name === "de-verb");
  const fromExp = head?.expansion ? parseDeVerbExpansion(head.expansion) : {};
  const fromArg = head?.args?.["1"] ? parseDeVerbArg(head.args["1"]) : {};

  let pret = pickPreteriteIndicative(entry) || fromExp.pret || fromArg.pret;
  let part = pickPartizipII(entry) || fromExp.part || fromArg.part;
  if (pret && /stünde|stätte|ginge|würde/i.test(pret)) {
    pret = pickPreteriteIndicative(entry) || fromExp.pret;
  }

  const aux = pickAuxiliary(entry, part);
  const auxShort = aux === "sein" ? "ist" : "hat";
  const perfPhrase = part ? `${auxShort} ${part}` : `${auxShort} —`;

  return [lemma, pret || "—", perfPhrase];
}