import { lumiereSousParanoia } from "@/components/replay/voyages-3d";

it.each([4, 10])("à ×%d, Nocturne n'éteint jamais la carte plus d'une seconde réelle", (vitesse) => {
  const instants = Array.from({ length: 4000 }, (_, i) => (i - 2000) * 10);
  const eteints = instants.filter((t) => lumiereSousParanoia(t, vitesse) < 1);
  expect(eteints.length).toBeGreaterThan(0);
  expect((eteints.at(-1)! - eteints[0]!) / vitesse).toBeLessThan(1000);
  expect(Math.min(...instants.map((t) => lumiereSousParanoia(t, vitesse)))).toBeGreaterThan(0.1);
});
