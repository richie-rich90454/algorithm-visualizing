/**
 * rolling-hash-2d.test.ts – Minimum viable test for the 2D Rolling Hash.
 */

import { describe, expect, it } from "vitest";
import rollingHash2d from "./rolling-hash-2d";

describe("RollingHash2d", () => {
    it("yields at least one frame", () => {
        const generator = rollingHash2d.run(rollingHash2d.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = rollingHash2d.run(rollingHash2d.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds the pattern at every matching position", () => {
        const list = [...rollingHash2d.run(rollingHash2d.defaultInput)];
        const final = list[list.length - 1];
        expect(final?.meta.matches).toBe(1);
        expect(final?.description).toContain("(0,2)");
    });

    it("finds exactly the positions a naive 2D search finds", () => {
        const cases: Array<{ grid: string[][]; pattern: string[][] }> = [
            {
                grid: [
                    ["a", "b"],
                    ["b", "a"],
                    ["a", "b"],
                ],
                pattern: [
                    ["a", "b"],
                    ["b", "a"],
                ],
            },
            {
                grid: [
                    ["x", "y", "x"],
                    ["y", "x", "y"],
                    ["x", "y", "x"],
                ],
                pattern: [
                    ["x", "y"],
                    ["y", "x"],
                ],
            },
            {
                grid: [
                    ["a", "a"],
                    ["a", "a"],
                ],
                pattern: [["a"]],
            },
            {
                grid: [
                    ["a", "b"],
                    ["c", "d"],
                ],
                pattern: [["z"]],
            },
        ];
        for (const { grid, pattern } of cases) {
            const pr = pattern.length;
            const pc = pattern[0]?.length ?? 0;
            const expected: string[] = [];
            for (let r = 0; r + pr <= grid.length; r += 1) {
                for (let c = 0; c + pc <= (grid[0]?.length ?? 0); c += 1) {
                    let ok = true;
                    for (let i = 0; i < pr && ok; i += 1) {
                        for (let j = 0; j < pc && ok; j += 1) {
                            if (grid[r + i]?.[c + j] !== pattern[i]?.[j]) ok = false;
                        }
                    }
                    if (ok) expected.push(`(${r},${c})`);
                }
            }
            const list = [...rollingHash2d.run({ grid, pattern })];
            const last = list[list.length - 1];
            if (expected.length > 0) expect(last?.description).toContain(expected.join(", "));
            else expect(last?.description).toContain("not found");
        }
    });
});
