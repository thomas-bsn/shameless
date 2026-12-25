import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LIEN_DU_COMPANION } from "@/lib/liens";
import { mockApi, problem } from "@/test/api";
import { renderApp } from "@/test/render";

describe("Page du Companion", () => {
  it("se télécharge sans compte, puis montre comment passer l'avertissement de Windows", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/companion");

    const lien = await screen.findByRole("link", { name: "Télécharger pour Windows" });
    expect(lien).toHaveAttribute("href", LIEN_DU_COMPANION);
    expect(screen.getByText(/Il ne marche que sur Windows/)).toBeInTheDocument();
    lien.addEventListener("click", (e) => e.preventDefault());
    await userEvent.click(lien);

    expect(await screen.findByRole("dialog", { name: "Windows va râler, c'est normal" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Informations complémentaires" }));
    await userEvent.click(screen.getByRole("button", { name: "Exécuter quand même" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("s'ouvre depuis l'étape du Companion de l'aide", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    const { router } = renderApp("/tutoriel?role=organisateur");

    await userEvent.click(await screen.findByRole("button", { name: "Lance le Companion" }));
    await userEvent.click(screen.getByRole("link", { name: "Télécharger le Companion" }));
    expect(router.state.location.pathname).toBe("/companion");
  });
});
