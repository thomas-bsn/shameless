import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FUSEAU_PAR_DEFAUT, validerCleRiot, validerFuseau } from "../src/validation.ts";

describe("validerCleRiot", () => {
  it("accepte une clé vide : l'Instance fonctionne sans les fonctions Riot", () => {
    assert.deepEqual(validerCleRiot(""), { ok: true, valeur: "" });
    assert.deepEqual(validerCleRiot("  "), { ok: true, valeur: "" });
  });

  it("accepte une clé RGAPI-…", () => {
    const cle = "RGAPI-12345678-abcd-4ef0-9abc-0123456789ab";
    assert.deepEqual(validerCleRiot(` ${cle} `), { ok: true, valeur: cle });
  });

  it("refuse une clé sans préfixe ou mal formée, sans la répéter", () => {
    for (const cle of ["12345678-abcd", "RGAPI-", "RGAPI-abc def", "rgapi-secret-secret"]) {
      const r = validerCleRiot(cle);
      assert.equal(r.ok, false);
      assert.ok(!JSON.stringify(r).includes(cle));
    }
    const r = validerCleRiot("pas-une-cle");
    assert.ok(!r.ok && /RGAPI-/.test(r.erreur));
  });
});

describe("validerFuseau", () => {
  it("propose Europe/Paris par défaut", () => {
    assert.equal(FUSEAU_PAR_DEFAUT, "Europe/Paris");
    assert.deepEqual(validerFuseau(""), { ok: true, valeur: "Europe/Paris" });
  });

  it("accepte un fuseau IANA et le rend dans sa casse canonique", () => {
    assert.deepEqual(validerFuseau("America/New_York"), { ok: true, valeur: "America/New_York" });
    assert.deepEqual(validerFuseau("europe/paris"), { ok: true, valeur: "Europe/Paris" });
  });

  it("refuse un fuseau inconnu", () => {
    assert.equal(validerFuseau("Paris").ok, false);
    assert.equal(validerFuseau("UTC+2").ok, false);
  });

  it("vouvoie l'Opérateur dans tous les messages, comme le reste du wizard", () => {
    const messages = [
      validerCleRiot("abc"), validerCleRiot("RGAPI-a b"), validerFuseau("a b"), validerFuseau("Nulle/Part"),
    ].map((r) => (r.ok ? "" : r.erreur));
    for (const m of messages) assert.doesNotMatch(m, /\b(tu|ton|ta|tes|toi|Indique|Retire|Utilise|désactive)\b/i, m);
  });
});
