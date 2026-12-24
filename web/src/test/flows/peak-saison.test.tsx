import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SelecteurDePeak } from "@/components/selecteur-de-peak";
import { mockApi } from "../api";
import { renderComponent } from "../render";

const saisons = { saisons: ["S24", "S25", "S26"], courante: "S26" };

describe("Sélecteur de peak (rang et saison)", () => {
  it("propose les saisons de S24 à la saison courante, la courante étant choisie d'office", async () => {
    mockApi({ "GET /players/peak/saisons": saisons });
    renderComponent(<SelecteurDePeak onValider={() => {}} />);

    const choix = within(await screen.findByRole("group", { name: "Saison du peak" })).getAllByRole("button");
    expect(choix.map((b) => b.textContent)).toEqual(["S24", "S25", "S26"]);
    expect(choix.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
  });

  it("valide le rang avec la saison choisie", async () => {
    mockApi({ "GET /players/peak/saisons": saisons });
    const onValider = vi.fn();
    renderComponent(<SelecteurDePeak onValider={onValider} />);

    await userEvent.click(await screen.findByRole("button", { name: "Emerald" }));
    await userEvent.click(screen.getByRole("button", { name: "III" }));
    await userEvent.click(screen.getByRole("button", { name: "S24" }));
    await userEvent.clear(screen.getByLabelText("LP du peak"));
    await userEvent.type(screen.getByLabelText("LP du peak"), "12");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le peak" }));

    await waitFor(() =>
      expect(onValider).toHaveBeenCalledWith({ peakTier: "EMERALD", peakDivision: 3, peakSeason: "S24", peakLp: 12 }),
    );
  });

  it("n'envoie pas de division pour un rang Master ou plus", async () => {
    mockApi({ "GET /players/peak/saisons": saisons });
    const onValider = vi.fn();
    renderComponent(<SelecteurDePeak onValider={onValider} />);

    await userEvent.click(await screen.findByRole("button", { name: "Master" }));
    expect(screen.queryByRole("group", { name: "Division du peak" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le peak" }));

    await waitFor(() =>
      expect(onValider).toHaveBeenCalledWith({ peakTier: "MASTER", peakDivision: null, peakSeason: "S26", peakLp: 0 }),
    );
  });

  it("part du peak existant quand il y en a un", async () => {
    mockApi({ "GET /players/peak/saisons": saisons });
    renderComponent(
      <SelecteurDePeak
        initial={{ peakTier: "DIAMOND", peakDivision: 2, peakSeason: "S25", peakLp: 40 }}
        onValider={() => {}}
      />,
    );

    expect(await screen.findByRole("button", { name: "S25" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Diamond" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "II" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("LP du peak")).toHaveValue(40);
  });
});
