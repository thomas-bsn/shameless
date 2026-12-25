import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInstanceEnv, validateConfig } from "../src/config.ts";

const valide = {
  publicUrl: "https://shameless.example.org",
  clientId: "123456789012345678",
  clientSecret: "abcdefghijklmnopqrstuvwxyz012345",
  guildId: "987654321098765432",
};
const gen = { postgresPassword: "pg-secret" };

describe("options facultatives (#71)", () => {
  it("laisse toutes les options vides : Riot absente, fuseau Europe/Paris, aucune variable du bot", () => {
    const r = validateConfig(valide);
    assert.deepEqual(r.errors, {});
    assert.equal(r.value?.riotKey, "");
    assert.equal(r.value?.timezone, "Europe/Paris");
    const env = buildInstanceEnv({ ...r.value!, superadminId: "111111111111111111" }, { postgresPassword: "x" });
    assert.equal(env.RIOT_API_KEY, "");
    assert.equal(env.SHAMELESS_TIMEZONE, "Europe/Paris");
    for (const nom of Object.keys(env)) assert.ok(!/^SHAMELESS_(BOT|WEB|WEBHOOK)/.test(nom), nom);
  });

  it("valide la clé Riot et le fuseau avec les messages du module de validation, sans répéter la clé", () => {
    const r = validateConfig({ ...valide, riotKey: "secret-pas-riot", timezone: "Mars/Olympus" });
    assert.match(r.errors.riotKey ?? "", /RGAPI-/);
    assert.ok(!r.errors.riotKey?.includes("secret-pas-riot"));
    assert.ok(r.errors.timezone);
    const ok = validateConfig({ ...valide, riotKey: " RGAPI-abc-123 ", timezone: "europe/paris" });
    assert.equal(ok.value?.riotKey, "RGAPI-abc-123");
    assert.equal(ok.value?.timezone, "Europe/Paris");
  });

  it("écrit la clé Riot et le fuseau dans instance.env", () => {
    const v = validateConfig({ ...valide, riotKey: "RGAPI-abc-123", timezone: "America/New_York" }).value!;
    const env = buildInstanceEnv({ ...v, superadminId: "111111111111111111" }, gen);
    assert.equal(env.RIOT_API_KEY, "RGAPI-abc-123");
    assert.equal(env.SHAMELESS_TIMEZONE, "America/New_York");
  });
});
