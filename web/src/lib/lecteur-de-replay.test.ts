import { creerLecteur } from "@/lib/lecteur-de-replay";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("avance à la vitesse choisie, s'arrête à la fin et repart du début", () => {
  const lecteur = creerLecteur(10_000, 10);
  lecteur.lire();
  vi.advanceTimersByTime(500);
  expect(lecteur.t).toBeGreaterThan(4000);
  expect(lecteur.t).toBeLessThanOrEqual(5000);
  vi.advanceTimersByTime(2000);
  expect(lecteur).toMatchObject({ t: 10_000, enLecture: false });
  lecteur.lire();
  expect(lecteur).toMatchObject({ t: 0, enLecture: true });
  lecteur.arreter();
});
