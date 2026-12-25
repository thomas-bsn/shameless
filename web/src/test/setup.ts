import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Les tests lisent l'état final : animations réduites, sauf si un test simule autre chose.
window.matchMedia ??= ((query: string) => ({
  matches: query.includes("prefers-reduced-motion"),
  addEventListener() {},
  removeEventListener() {},
})) as unknown as typeof window.matchMedia;
