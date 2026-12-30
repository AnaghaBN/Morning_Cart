import { describe, expect, it } from "vitest";
import {
  isAllowedComplementCategory,
  isTooSimilarToPivot,
} from "./complement-guardrails";

describe("complement guardrails", () => {
  it("allows configured complement categories for coffee", () => {
    expect(isAllowedComplementCategory("coffee", "brewing")).toBe(true);
    expect(isAllowedComplementCategory("coffee", "coffee")).toBe(false);
  });

  it("flags near-duplicate embeddings as too similar", () => {
    const a = [1, 0, 0];
    const b = [0.99, 0.01, 0];
    expect(isTooSimilarToPivot(a, b)).toBe(true);
  });

  it("allows distinct embeddings", () => {
    const a = [1, 0, 0];
    const b = [0, 1, 0];
    expect(isTooSimilarToPivot(a, b)).toBe(false);
  });
});