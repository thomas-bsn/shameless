import { donneLAme, dragonsA, larvesA, nomDeLaPrise } from "@/lib/objectifs";
import type { EvenementDeReplay } from "@/lib/replay";

const dragon = (minute: number, side: string, element: string | null): EvenementDeReplay => ({
  t: minute * 60_000, type: "objectif", x: 9800, y: 4400, side, detail: "dragon", element, tueur: 1, victime: null, assistants: [],
});
const a = (minute: number) => minute * 60_000;
// La suite des dragons d'une vraie game de 40 minutes.
const GAME = [dragon(11, "red", "hextech"), dragon(16, "red", "earth"), dragon(22, "red", "water"), dragon(27, "red", "water"), dragon(34, "blue", "elder")];

it("suit les dragons dans l'ordre, du point d'âme à l'âme du quatrième", () => {
  expect(dragonsA(GAME, "red", a(16))).toEqual({ pris: ["hextech", "earth"], ancestraux: 0, pointDAme: false, ame: null });
  expect(dragonsA(GAME, "red", a(22))).toMatchObject({ pris: ["hextech", "earth", "water"], pointDAme: true, ame: null });
  expect(dragonsA(GAME, "red", a(27))).toMatchObject({ pointDAme: false, ame: "water" });
  expect(GAME.map((e) => donneLAme(GAME, e))).toEqual([false, false, false, true, false]);
});

it("compte l'ancestral à part, sans le mêler à l'âme", () => {
  expect(dragonsA(GAME, "blue", a(40))).toEqual({ pris: [], ancestraux: 1, pointDAme: false, ame: null });
  const quatrieme = [...["fire", "air", "earth"].map((e, i) => dragon(i, "blue", e)), dragon(5, "blue", "elder")];
  expect(dragonsA(quatrieme, "blue", a(6))).toMatchObject({ ancestraux: 1, pointDAme: true, ame: null });
});

it("n'annonce plus de point d'âme quand l'adversaire a pris l'âme", () => {
  const evenements = [...["fire", "air", "earth"].map((e, i) => dragon(i, "blue", e)), ...GAME.slice(0, 4)];
  expect(dragonsA(evenements, "blue", a(23)).pointDAme).toBe(true);
  expect(dragonsA(evenements, "blue", a(28)).pointDAme).toBe(false);
});

it("ne devine pas l'âme quand un élément est inconnu", () => {
  const evenements = [dragon(1, "red", null), ...GAME.slice(0, 3)];
  expect(dragonsA(evenements, "red", a(30))).toEqual({ pris: [null, "hextech", "earth", "water"], ancestraux: 0, pointDAme: false, ame: null });
});

it("nomme les prises et compte les larves par équipe", () => {
  expect(nomDeLaPrise(GAME[2]!)).toBe("Dragon des océans");
  expect(nomDeLaPrise(dragon(1, "red", null))).toBe("Dragon");
  const larve = (t: number, side: string) => ({ ...dragon(t, side, null), detail: "grubs" });
  expect(larvesA([larve(8, "red"), larve(8, "blue"), larve(9, "red")], "red", a(9))).toBe(2);
});
