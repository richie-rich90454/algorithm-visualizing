/**
 * gessel-viennot-nonintersecting-paths.test.ts - Brute-force path-family
 * oracle, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gessel-viennot-nonintersecting-paths";

type Cell = [number, number];

function allPaths(start: Cell, end: Cell): Cell[][] {
    const paths: Cell[][] = [];
    const walk = (row: number, col: number, acc: Cell[]): void => {
        acc.push([row, col]);
        if (row === end[0] && col === end[1]) {
            paths.push(acc.map((cell) => [...cell] as Cell));
        } else {
            if (row < end[0]) {
                walk(row + 1, col, acc);
            }
            if (col < end[1]) {
                walk(row, col + 1, acc);
            }
        }
        acc.pop();
    };
    walk(start[0], start[1], []);
    return paths;
}

function disjoint(a: Cell[], b: Cell[]): boolean {
    const seen = new Set(a.map(([row, col]) => `${row},${col}`));
    return b.every(([row, col]) => !seen.has(`${row},${col}`));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("GesselViennotNonintersectingPaths", () => {
    it("matches a brute-force enumeration of disjoint path families", () => {
        const input = mod.defaultInput as {
            rows: number;
            cols: number;
            sources: Cell[];
            targets: Cell[];
        };
        const [s0, s1] = input.sources as [Cell, Cell];
        const [t0, t1] = input.targets as [Cell, Cell];

        const p00 = allPaths(s0, t0);
        const p01 = allPaths(s0, t1);
        const p10 = allPaths(s1, t0);
        const p11 = allPaths(s1, t1);

        // Independent binomial counts for the four single-path totals.
        const choose = (n: number, k: number): number => {
            let result = 1;
            for (let i = 0; i < k; i += 1) {
                result = (result * (n - i)) / (i + 1);
            }
            return Math.round(result);
        };
        expect(p00.length).toBe(choose(7, 3));
        expect(p01.length).toBe(choose(8, 4));
        expect(p10.length).toBe(choose(6, 2));
        expect(p11.length).toBe(choose(7, 3));

        let identity = 0;
        for (const p of p00) {
            for (const q of p11) {
                if (disjoint(p, q)) {
                    identity += 1;
                }
            }
        }
        let swapped = 0;
        for (const p of p01) {
            for (const q of p10) {
                if (disjoint(p, q)) {
                    swapped += 1;
                }
            }
        }

        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta["det"]).toBe(identity - swapped);
        // With sources above targets in the same order, no swapped family fits.
        expect(swapped).toBe(0);
        expect(identity).toBe(175);
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("handles a tiny grid without throwing", () => {
        const frames = [...mod.run({ rows: 2, cols: 2, sources: [[0, 0], [1, 0]], targets: [[0, 1], [1, 1]] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["det"]).toBe(1);
    });

    it("survives malformed input", () => {
        const frames = [...mod.run({ rows: Number.NaN, cols: -3, sources: [], targets: null })];
        expect(frames.length).toBeGreaterThan(0);
    });
});
