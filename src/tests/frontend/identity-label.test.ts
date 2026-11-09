import { describe, expect, it } from "vitest";
import { identityInitial } from "@/frontend/identity-label";

describe("identity marks preserve complete user-perceived characters", () => {
  it.each([
    ["  alex", "A"],
    ["Jo", "J"],
    ["東京のチーム", "東"],
    ["e\u0301quipe", "E\u0301"],
    ["🚀 Release", "🚀"],
    ["👩🏽‍💻 Engineering", "👩🏽‍💻"],
    ["🇮🇳 Team", "🇮🇳"],
    ["   ", "?"],
  ])("renders %j without splitting its first grapheme", (name, expected) => {
    expect(identityInitial(name)).toBe(expected);
  });
});
