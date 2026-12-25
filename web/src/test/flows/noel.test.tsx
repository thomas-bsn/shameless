import { screen } from "@testing-library/react";
import { splashUrl } from "@/lib/images-de-champion";
import { mockApi } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const instance = (noel: boolean) => ({ "GET /auth/me": user(), "GET /instance": { sitePublic: true, fondEnClips: true, theme: noel ? "Noel" : "Aucun" }, "GET /soirees/open": { soiree: null } });

describe("Thème de Noël", () => {
  it("allumé, change l'accueil et sort les skins d'hiver", async () => {
    mockApi(instance(true));
    renderApp("/soiree");

    expect(await screen.findByRole("heading", { name: /avant la bûche/ })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("noel");
    expect(splashUrl("Lulu")).toContain("Lulu_4.jpg");
    expect(splashUrl("Lulu", 0)).toContain("Lulu_0.jpg");
  });

  it("éteint, laisse le site tel quel", async () => {
    mockApi(instance(false));
    renderApp("/soiree");

    expect(await screen.findByRole("heading", { name: /On joue/ })).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("noel");
    expect(splashUrl("Lulu")).toContain("Lulu_0.jpg");
  });

  it("ne touche pas à la draft des champions, qui n'a pas non plus de pied de page", async () => {
    mockApi(instance(true));
    renderApp("/draft/capitaine/secret");

    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("noel");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });
});

describe("Pied de page", () => {
  it("dit qui a fait le site et mène à Discord", async () => {
    mockApi(instance(false));
    renderApp("/soiree");

    expect(await screen.findByRole("contentinfo")).toHaveTextContent("gslastplayer");
    expect(screen.getByRole("link", { name: "M'écrire sur Discord" })).toHaveAttribute("href", expect.stringContaining("https://discord.com/"));
  });
});
