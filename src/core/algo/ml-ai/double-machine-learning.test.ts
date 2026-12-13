/**
 * double-machine-learning.test.ts - Independent cross-fitted refit from the
 * recorded data and folds, bias comparison, determinism, frame shape,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./double-machine-learning";
import type { VisualFrame } from "@/types";

/** Independent least squares for y on [1, x]. */
function ols(rows: Array<[number, number]>): [number, number] {
    const n = rows.length;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (const [x, y] of rows) {
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
    }
    const denom = n * sxx - sx * sx;
    const slope = (n * sxy - sx * sy) / denom;
    return [(sy - slope * sx) / n, slope];
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(4);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    expect(lines).toEqual(new Set(mod.pseudocode?.map((_, index) => index) ?? []));
}

describe("Double Machine Learning", () => {
    it("recomputes the cross-fitted estimate from the recorded data", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta ?? {};
        const n = Number(meta["n"]);
        checkFrames(frames, n);
        const xs = meta["x"] as number[];
        const ds = meta["d"] as number[];
        const ys = meta["y"] as number[];
        const fold = meta["fold"] as number[];
        const folds = Number(meta["folds"]);

        const resY = Array<number>(n).fill(0);
        const resD = Array<number>(n).fill(0);
        for (let k = 0; k < folds; k += 1) {
            const train = Array.from({ length: n }, (_, i) => i).filter((i) => fold[i] !== k);
            const outcome = ols(train.map((i) => [xs[i]!, ys[i]!]));
            const treatment = ols(train.map((i) => [xs[i]!, ds[i]!]));
            for (let i = 0; i < n; i += 1) {
                if (fold[i] === k) {
                    resY[i] = ys[i]! - (outcome[0] + outcome[1] * xs[i]!);
                    resD[i] = ds[i]! - (treatment[0] + treatment[1] * xs[i]!);
                }
            }
        }
        let cross = 0;
        let square = 0;
        for (let i = 0; i < n; i += 1) {
            cross += resY[i]! * resD[i]!;
            square += resD[i]! ** 2;
        }
        expect(Number(meta["thetaDml"])).toBeCloseTo(cross / square, 10);
        const naive = ols(ds.map((d, i) => [d, ys[i]!] as [number, number]))[1];
        expect(Number(meta["thetaNaive"])).toBeCloseTo(naive, 10);
    });

    it("removes most of the confounding bias of the naive estimate", () => {
        const meta = [...mod.run(mod.defaultInput)].at(-1)?.meta ?? {};
        const theta = 0.5;
        const dml = Number(meta["thetaDml"]);
        const naive = Number(meta["thetaNaive"]);
        expect(Math.abs(dml - theta)).toBeLessThan(0.1);
        expect(Math.abs(naive - theta)).toBeGreaterThan(Math.abs(dml - theta));
    });

    it("is reproducible for a fixed seed and changes with the seed", () => {
        const a = [...mod.run({ seed: 4 })].at(-1)?.meta;
        const b = [...mod.run({ seed: 4 })].at(-1)?.meta;
        const c = [...mod.run({ seed: 5 })].at(-1)?.meta;
        expect(a?.["x"]).toEqual(b?.["x"]);
        expect(a?.["x"]).not.toEqual(c?.["x"]);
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
