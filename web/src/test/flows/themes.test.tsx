import { screen } from "@testing-library/react";
import { splashUrl } from "@/lib/images-de-champion";
import { mockApi } from "@/test/api";
import type { Schemas } from "@/api/client";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const instance = (theme: Schemas["ThemeDuSite"]) => ({ "GET /auth/me": user(), "GET /instance": { sitePublic: true, fondEnClips: true, theme }, "GET /soirees/open": { soiree: null } });

describe("Thème de Noël", () => {
  it("allumé, change l'accueil et sort les skins d'hiver", async () => {
    mockApi(instance("Noel"));
    renderApp("/soiree");

    expect(await screen.findByRole("heading", { name: /avant la bûche/ })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("noel");
    expect(splashUrl("Lulu")).toContain("Lulu_4.jpg");
    expect(splashUrl("Lulu", 0)).toContain("Lulu_0.jpg");
  });

  it("éteint, laisse le site tel quel", async () => {
    mockApi(instance("Aucun"));
    renderApp("/soiree");

    expect(await screen.findByRole("heading", { name: /On joue/ })).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("noel");
    expect(splashUrl("Lulu")).toContain("Lulu_0.jpg");
  });

  it("ne touche pas à la draft des champions, qui n'a pas non plus de pied de page", async () => {
    mockApi(instance("Noel"));
    renderApp("/draft/capitaine/secret");

    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("noel");
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });
});

describe("Thème Ramadan", () => {
  it("allumé, change l'accueil, allume les lanternes et laisse les skins de base", async () => {
    mockApi(instance("Ramadan"));
    const { container } = renderApp("/soiree");

    expect(await screen.findByRole("heading", { name: /après l'iftar/ })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("ramadan");
    expect(document.documentElement).not.toHaveClass("noel");
    expect(container.querySelectorAll(".lanternes svg")).toHaveLength(7);
    expect(splashUrl("Lulu")).toContain("Lulu_0.jpg");
  });
});

describe("Icône de l'onglet", () => {
  it.each([["Noel", "/favicon-noel.png"], ["Ramadan", "/favicon-ramadan.png"], ["Aucun", "/favicon.png"]] as const)("suit le thème %s", async (theme, icone) => {
    const lien = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon", href: "/autre.png" }));
    mockApi(instance(theme));
    renderApp("/soiree");

    await screen.findByRole("contentinfo");
    expect(lien).toHaveAttribute("href", icone);
    lien.remove();
  });
});

describe("Pied de page", () => {
  it("dit qui a fait le site et mène à Discord", async () => {
    mockApi(instance("Aucun"));
    renderApp("/soiree");

    expect(await screen.findByRole("contentinfo")).toHaveTextContent("gslastplayer");
    expect(screen.getByRole("link", { name: "M'écrire sur Discord" })).toHaveAttribute("href", expect.stringMatching(/^https:\/\/discord\.com\/users\/\d+$/));
  });
});
