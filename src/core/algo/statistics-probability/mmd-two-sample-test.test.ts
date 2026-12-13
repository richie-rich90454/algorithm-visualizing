/**
 * mmd-two-sample-test.test.ts - Independent Gram-matrix statistic and
 * permutation p-value from the recorded label vectors, determinism, frame
 * shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mmd-two-sample-test";
import type { VisualFrame } from "@/types";

function mmd2(pool: number[], labels: number[], sigma: number): number {
    const groups = [0, 1].map((g) =>
        pool.map((_, i) => i).filter((i) => labels[i] === g),
    );
    const meanWithin = (indices: number[]): number => {
        let total = 0;
        for (const i of indices) {
            for (const j of indices) {
                total += Math.exp(-((pool[i]! - pool[j]!) ** 2) / (2 * sigma * sigma));
            }
        }
        return total / (indices.length * indices.length);
    };
    let cross = 0;
    for (const i of groups[0]!) {
        for (const j of groups[1]!) {
            cross += Math.exp(-((pool[i]! - pool[j]!) ** 2) / (2 * sigma * sigma));
        }
    }
    cross /= groups[0]!.length * groups[1]!.length;
    return meanWithin(groups[0]!) + meanWithin(groups[1]!) - 2 * cross;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("MMD Two-Sample Test", () => {
    it("recomputes the statistic and the permutation p-value", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const pool = meta["poolValues"] as number[];
        const sigma = Number(meta["sigma"]);
        const observed = mmd2(pool, meta["groupLabels"] as number[], sigma);
        expect(Number(meta["mmd2"])).toBeCloseTo(observed, 10);

        const permutations = Number(meta["permutations"]);
        const flat = meta["permutationLabelsFlat"] as number[];
        const size = pool.length;
        expect(flat.length).toBe(permutations * size);
        let exceed = 0;
        for (let p = 0; p < permutations; p += 1) {
            const labels = flat.slice(p * size, (p + 1) * size);
            expect(labels.filter((value) => value === 0).length).toBe(Number(meta["nA"]));
            if (mmd2(pool, labels, sigma) >= observed - 1e-12) {
                exceed += 1;
            }
        }
        expect(Number(meta["pValue"])).toBeCloseTo((1 + exceed) / (1 + permutations), 12);
    });

    it("gives a small p-value for clearly separated samples", () => {
        const meta = [...mod.run(mod.defaultInput)].at(-1)?.meta ?? {};
        expect(Number(meta["pValue"])).toBeLessThan(0.05);
    });

    it("is reproducible for a fixed seed and changes with the seed", () => {
        const a = [...mod.run({ seed: 1, permutations: 20 })].at(-1)?.meta;
        const b = [...mod.run({ seed: 1, permutations: 20 })].at(-1)?.meta;
        const c = [...mod.run({ seed: 2, permutations: 20 })].at(-1)?.meta;
        expect(a?.["permutationLabelsFlat"]).toEqual(b?.["permutationLabelsFlat"]);
        expect(a?.["permutationLabelsFlat"]).not.toEqual(c?.["permutationLabelsFlat"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
