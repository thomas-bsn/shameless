import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi, problem } from "@/test/api";
import { renderApp } from "@/test/render";

describe("Tutoriel", () => {
  it("s'ouvre sans connexion depuis l'accueil", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/");

    await userEvent.click(await screen.findByRole("link", { name: "Comment ça marche" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Comment ça marche" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Connexion" })).not.toBeInTheDocument();
  });

  it("mène du choix du rôle à la dernière étape, puis laisse rechoisir", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    await userEvent.click(await screen.findByRole("link", { name: "Je suis capitaine" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Ouvre ton lien" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Suivant" }));
    expect(screen.getByRole("heading", { level: 1, name: "Mets-toi prêt" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("heading", { level: 1, name: "Jouez" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aller à Ce soir" })).toHaveAttribute("href", "/soiree");

    await userEvent.click(screen.getByRole("link", { name: "Changer de rôle" }));
    await userEvent.click(await screen.findByRole("link", { name: "J'organise" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Ouvre la soirée" })).toBeInTheDocument();
  });

  it("explique qui est quoi avec le vocabulaire du projet", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    const sujet = await screen.findByRole("region", { name: "Qui est quoi" });
    for (const role of ["Joueur", "Capitaine", "Organisateur", "Administrateur", "Spectateur"]) {
      expect(within(sujet).getByText(role, { selector: "dt" })).toBeInTheDocument();
    }
  });

  it("explique le calcul du cost : départ, ajustements, seuil et exemple", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    const sujet = await screen.findByRole("region", { name: "Comment est calculé le cost ?" });
    expect(within(sujet).getByText("Emerald, Diamond").nextElementSibling).toHaveTextContent("4");
    for (const mot of [/jusqu'à 0,7 point/, /jusqu'à 0,3 point/, /5 games terminées/, /arrondi à 3,5/]) {
      expect(sujet).toHaveTextContent(mot);
    }
  });

  it.each(["LoL Proximity Chat"])("présente %s avec l'étiquette Bientôt et les trois blocs", async (titre) => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    const sujet = await screen.findByRole("region", { name: new RegExp(`^${titre}`) });
    expect(within(sujet).getByText("Bientôt")).toBeInTheDocument();
    for (const bloc of ["À quoi ça sert", "Pourquoi", "Comment ça marche"]) {
      expect(within(sujet).getByRole("heading", { name: bloc })).toBeInTheDocument();
    }
  });

  it("explique comment lancer une game, sans étiquette Bientôt, avec le vrai parcours", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    const sujet = await screen.findByRole("region", { name: "Lancer une game" });
    expect(within(sujet).queryByText("Bientôt")).not.toBeInTheDocument();
    for (const bloc of ["À quoi ça sert", "Pourquoi", "Comment ça marche"]) {
      expect(within(sujet).getByRole("heading", { name: bloc })).toBeInTheDocument();
    }
    for (const mot of [/Picker/, /Capitaines/, /prêt/, /Reset/, /pause/, /automatiquement/, /chaque game/, /rien à lancer/]) {
      expect(sujet).toHaveTextContent(mot);
    }
  });

  it("explique le Companion : installation Windows, avertissement, connexion, état prêt et procédure d'échec", async () => {
    mockApi({ "GET /auth/me": problem(401) });
    renderApp("/tutoriel");

    const sujet = await screen.findByRole("region", { name: "Companion" });
    expect(within(sujet).queryByText("Bientôt")).not.toBeInTheDocument();
    for (const bloc of ["À quoi ça sert", "Pourquoi", "Comment ça marche"]) {
      expect(within(sujet).getByRole("heading", { name: bloc })).toBeInTheDocument();
    }
    for (const mot of [
      /Windows 10 ou 11 seulement/,
      /éditeur inconnu/,
      /Informations complémentaires/,
      /Exécuter quand même/,
      /Se connecter avec Discord/,
      /une seule fois/,
      /affiche Prêt/,
      /customs 5v5/,
      /Fichier de Rapport/,
      /Superadministrateur ou Administrateur/,
      /importe/,
    ]) {
      expect(sujet).toHaveTextContent(mot);
    }
    expect(within(sujet).getByRole("link", { name: /Télécharger le Companion/ })).toHaveAttribute(
      "href",
      "https://github.com/thomas-bsn/shameless/releases/latest/download/shameless-companion.exe",
    );
  });
});
