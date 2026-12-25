import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi } from "@/test/api";
import { player, user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

/** Une ouverture de 836 px de haut : jsdom ne calcule aucune mise en page. */
const ouvrir = async ({ reduit = false } = {}) => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(836);
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: reduit && media.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} }));
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  vi.stubGlobal("scrollY", 0);
  mockApi({
    "GET /auth/me": user(),
    "GET /players": [],
    "GET /players/7": player({ id: 7, prenom: "Aldric", riotId: "Aldric#EUW", avatarUrl: null, banniereUrl: null }),
  });
  renderApp("/joueurs/7");
  const ouverture = (await screen.findByRole("heading", { level: 1, name: "Aldric" })).closest("header")!;
  const defiler = (y: number) => {
    vi.stubGlobal("scrollY", y);
    fireEvent.scroll(window);
  };
  return { ouverture, scrollTo, defiler };
};

afterEach(() => vi.restoreAllMocks());

describe("Ouverture de la fiche publique", () => {
  it("se replie au défilement et retire les liens effacés", async () => {
    const { ouverture, defiler } = await ouvrir();
    expect(ouverture.style.getPropertyValue("--p")).toBe("0.0000");
    expect(ouverture).not.toHaveAttribute("data-replie");

    defiler(418);
    expect(ouverture.style.getPropertyValue("--p")).toBe("0.5000");
    expect(ouverture).toHaveAttribute("data-replie");

    defiler(0);
    expect(ouverture).not.toHaveAttribute("data-replie");
  });

  it("descend au clavier jusqu'aux stats, qui prennent le focus", async () => {
    const { scrollTo } = await ouvrir();
    screen.getByRole("button", { name: "Ses stats et ses games" }).focus();
    await userEvent.keyboard("{Enter}");

    expect(scrollTo).toHaveBeenCalledWith({ top: 836, behavior: "smooth" });
    expect(screen.getByRole("group", { name: "Ses stats et ses games" })).toHaveFocus();
  });

  it("ne bouge pas quand le système réduit les animations", async () => {
    const { ouverture, scrollTo, defiler } = await ouvrir({ reduit: true });
    defiler(600);
    expect(ouverture.style.getPropertyValue("--p")).toBe("0.0000");
    expect(ouverture).not.toHaveAttribute("data-replie");

    await userEvent.click(screen.getByRole("button", { name: "Ses stats et ses games" }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 836, behavior: "auto" });
  });
});
