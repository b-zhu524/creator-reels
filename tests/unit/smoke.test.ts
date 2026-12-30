import { expect, test } from "vitest";

test("unit tests run in fixture mode", () => {
  expect(process.env.SOURCES_MODE).toBe("fixture");
  expect(process.env.LLM_MODE).toBe("fixture");
});
