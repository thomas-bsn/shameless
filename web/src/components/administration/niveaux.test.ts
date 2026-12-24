import { costDepuisLaPosition } from "@/components/administration/niveaux";
import { costTier } from "@/lib/cost";

describe("costDepuisLaPosition", () => {
  it("reste entre 1 et 6, même hors de l'échelle", () => {
    expect(costDepuisLaPosition(-0.2)).toBe(1);
    expect(costDepuisLaPosition(0)).toBe(1);
    expect(costDepuisLaPosition(1)).toBe(6);
    expect(costDepuisLaPosition(1.4)).toBe(6);
  });

  it("donne toujours un cost du palier sous le pointeur", () => {
    const paliers = ["D", "C", "B", "A", "S", "SS"];
    for (let i = 0; i < 600; i++) {
      const part = (i + 0.5) / 600;
      expect(costTier(costDepuisLaPosition(part))).toBe(paliers[Math.floor(part * 6)]);
    }
  });
});
