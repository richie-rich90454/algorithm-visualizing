import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./moran-process";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: birth-death first-step formula built from p_i and q_i. */
function fixationOracle(k: number, n: number, r: number): number {
    if (k <= 0) return 0;
    if (k >= n) return 1;
    let product = 1;
    let partial = 0;
    let total = 0;
    for (let j = 1; j <= n - 1; j += 1) {
        const denominator = j * r + (n - j);
        const p = ((j * r) / denominator) * ((n - j) / n);
        const q = ((n - j) / denominator) * (j / n);
        product *= q / p;
        total += product;
        if (j <= k - 1) partial += product;
    }
    return (1 + partial) / (1 + total);
}

describe("Moran Process", () => {
    it("matches the birth-death oracle for many population and fitness values", () => {
        for (const n of [3, 5, 6, 9]) {
            for (const r of [0.5, 1, 2, 3.5]) {
                for (const k of [1, Math.floor(n / 2), n - 1]) {
                    const frames = [
                        ...mod.run({ population: n, fitness: r, mutants: k, maxSteps: 1 }),
                    ];
                    const meta = frames[0]!.meta;
                    expect(meta["fixationProbability"] as number).toBeCloseTo(
                        fixationOracle(k, n, r),
                        12,
                    );
                }
            }
        }
    });

    it("keeps the mutant count adjacent and ends in a consistent absorbing state", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        let previous = frames[0]!.meta["mutants"] as number;
        for (const frame of frames) {
            const count = frame.meta["mutants"] as number;
            expect(Math.abs(count - previous)).toBeLessThanOrEqual(1);
            previous = count;
        }
        const last = frames.at(-1)!;
        const count = last.meta["mutants"] as number;
        if (last.meta["absorbed"]) {
            expect(count === 0 || count === 6).toBe(true);
            expect(last.meta["outcome"]).toBe(count === 6 ? "mutant" : "resident");
        }
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
