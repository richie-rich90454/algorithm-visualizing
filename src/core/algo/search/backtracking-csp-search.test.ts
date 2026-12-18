/**
 * backtracking-csp-search.test.ts – Minimum viable test for Backtracking CSP Search.
 */

import { describe, expect, it } from "vitest";
import backtrackingCspSearch from "./backtracking-csp-search";

describe("BacktrackingCspSearch", () => {
    it("yields at least one frame", () => {
        const generator = backtrackingCspSearch.run(backtrackingCspSearch.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = backtrackingCspSearch.run(backtrackingCspSearch.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("returns the first lexicographic solution and clears the assignment on failure", () => {
        const frames = [...backtrackingCspSearch.run(backtrackingCspSearch.defaultInput)];
        expect(frames[frames.length - 1]?.meta.solution).toEqual(["X=1", "Y=2", "Z=1"]);

        const unsat = [...backtrackingCspSearch.run({ domains: { X: [1], Y: [1], Z: [1] } })];
        const last = unsat[unsat.length - 1];
        expect(last?.description).toContain("No solution");
        expect(last?.entities.every((entity) => entity.metadata.value === -1)).toBe(true);
    });
});
