import { choixDe, imageDe } from "@/lib/apparence";

const DISCORD = "https://cdn.discordapp.com/avatars/1/a.png";

describe("choixDe", () => {
  it("retrouve le champion et le skin d'une image enregistrée", () => {
    const choix = { source: "Champion" as const, championId: "LeeSin", skin: 12 };
    expect(choixDe(imageDe("Photo", choix, DISCORD), DISCORD)).toEqual(choix);
    expect(choixDe(imageDe("Banniere", choix, DISCORD), DISCORD)).toEqual(choix);
  });

  it("distingue Discord, une image envoyée et l'absence de choix", () => {
    expect(choixDe(DISCORD, DISCORD)).toEqual({ source: "Discord" });
    expect(choixDe("/api/profil/images/9f", DISCORD)).toEqual({ source: "Image", url: "/api/profil/images/9f" });
    expect(choixDe(null, DISCORD)).toBeNull();
  });
});
