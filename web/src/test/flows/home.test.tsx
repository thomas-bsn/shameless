import { screen, waitFor } from "@testing-library/react";
import type { Schemas } from "@/api/client";
import { mockApi, problem } from "@/test/api";
import { user } from "@/test/fixtures";
import { renderApp } from "@/test/render";

const ouverte: Schemas["OpenSoireeResponse"] = {
  soiree: { id: 7, status: "Open", openedAt: "2026-10-16T19:00:00Z", closedAt: null, picker: null },
};

describe("Accueil", () => {
  it.each([
    ["open", ouverte],
    ["closed", { soiree: null }],
  ])("sends a signed-in user straight to « Ce soir » when the Soirée is %s", async (_, soiree) => {
    mockApi({ "GET /auth/me": user(), "GET /soirees/open": soiree });

    const { router } = renderApp("/");

    await waitFor(() => expect(router.state.location.pathname).toBe("/soiree"));
  });

  it("does not ask a visitor's Soirée", async () => {
    const fetch = mockApi({ "GET /auth/me": problem(401), "GET /health": new Response("Healthy") });

    renderApp("/");

    expect(await screen.findByRole("link", { name: /Se connecter/ })).toBeInTheDocument();
    expect(fetch.mock.calls.some(([r]) => r.url.endsWith("/api/soirees/open"))).toBe(false);
  });
});
