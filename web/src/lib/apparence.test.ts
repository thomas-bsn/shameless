import { choixDe, imageDe } from "@/lib/apparence";

const COMPTES = { Discord: "https://cdn.discordapp.com/avatars/1/a.png", Riot: "https://exemple.test/profile-icons/29.jpg" };

describe("choixDe", () => {
  it("retrouve le champion et le skin d'une image enregistrée", () => {
    const choix = { source: "Champion" as const, championId: "LeeSin", skin: 12 };
    expect(choixDe(imageDe("Photo", choix, COMPTES), COMPTES)).toEqual(choix);
    expect(choixDe(imageDe("Banniere", choix, COMPTES), COMPTES)).toEqual(choix);
  });

  it("distingue Riot, Discord, une image envoyée et l'absence de choix", () => {
    expect(choixDe(COMPTES.Discord, COMPTES)).toEqual({ source: "Discord" });
    expect(choixDe(COMPTES.Riot, COMPTES)).toEqual({ source: "Riot" });
    expect(choixDe("/api/profil/images/9f", COMPTES)).toEqual({ source: "Image", url: "/api/profil/images/9f" });
    expect(choixDe(null, COMPTES)).toBeNull();
  });
});
