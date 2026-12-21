import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildVerbParts, pickPreteriteIndicative } from "./verb-parts-shared.mjs";

describe("buildVerbParts from Kaikki-shaped entries", () => {
  it("gehen uses ging and ist gegangen", () => {
    const entry = {
      word: "gehen",
      forms: [
        { form: "ging", tags: ["past"] },
        { form: "gegangen", tags: ["participle", "past"] },
        { form: "sein", tags: ["auxiliary"] },
      ],
      head_templates: [
        {
          name: "de-verb",
          args: { "1": "gehen<ging,gegangen.sein>" },
          expansion:
            "gehen (class 7 strong, third-person singular present geht, past tense ging, past participle gegangen, auxiliary sein)",
        },
      ],
    };
    assert.deepEqual(buildVerbParts(entry, "gehen"), ["gehen", "ging", "ist gegangen"]);
  });

  it("aufstehen uses stand auf and ist aufgestanden", () => {
    const entry = {
      word: "aufstehen",
      forms: [
        { form: "stand auf", tags: ["past"] },
        { form: "stünde auf", tags: ["past", "subjunctive"] },
        { form: "aufgestanden", tags: ["participle", "past"] },
        { form: "sein", tags: ["auxiliary"] },
        { form: "haben", tags: ["auxiliary"] },
      ],
      head_templates: [
        {
          name: "de-verb",
          expansion:
            "aufstehen (irregular strong, third-person singular present steht auf, past tense stand auf, past participle aufgestanden, auxiliary haben or sein)",
        },
      ],
    };
    assert.deepEqual(buildVerbParts(entry, "aufstehen"), [
      "aufstehen",
      "stand auf",
      "ist aufgestanden",
    ]);
    const pret = pickPreteriteIndicative(entry);
    assert.equal(pret, "stand auf");
    assert.doesNotMatch(pret, /stünde/);
  });
});