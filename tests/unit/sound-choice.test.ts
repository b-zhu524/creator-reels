import { afterEach, describe, expect, test, vi } from "vitest";
import { saveSoundChoice, wasSoundLeftOn } from "@/lib/sound-choice";

function stubStorage() {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the sound choice", () => {
  test("is off on the first visit", () => {
    stubStorage();
    expect(wasSoundLeftOn()).toBe(false);
  });

  test("is the last one saved", () => {
    stubStorage();
    saveSoundChoice(true);
    expect(wasSoundLeftOn()).toBe(true);
    saveSoundChoice(false);
    expect(wasSoundLeftOn()).toBe(false);
  });

  test("is off, without an error, if the browser blocks storage", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(() => saveSoundChoice(true)).not.toThrow();
    expect(wasSoundLeftOn()).toBe(false);
  });
});
