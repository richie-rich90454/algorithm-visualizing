/**
 * kauffman-bracket.test.ts - Independent state-sum oracle, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kauffman-bracket";

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return Math.round(result);
}

interface Oracle {
    bracket: Array<[number, number]>;
    jones: Array<[number, number]>;
}

function oracle(pd: number[][], writhe: number): Oracle {
    const labels = [...new Set(pd.flat())];
    const bracket = new Map<number, number>();
    for (let mask = 0; mask < 1 << pd.length; mask += 1) {
        const parent = new Map<number, number>(labels.map((label) => [label, label]));
        const find = (node: number): number => {
            let root = node;
            while (parent.get(root) !== root) {
                root = parent.get(root) as number;
            }
            return root;
        };
        const union = (a: number, b: number): void => {
            const rootA = find(a);
            const rootB = find(b);
            if (rootA !== rootB) {
                parent.set(rootB, rootA);
            }
        };
        let aCount = 0;
        let bCount = 0;
        pd.forEach((ends, index) => {
            const p = ends[0] as number;
            const q = ends[1] as number;
            const r = ends[2] as number;
            const s = ends[3] as number;
            if (((mask >> index) & 1) === 0) {
                aCount += 1;
                union(q, r);
                union(s, p);
            } else {
                bCount += 1;
                union(p, q);
                union(r, s);
            }
        });
        const loops = pd.length === 0 ? 1 : new Set(labels.map(find)).size;
        const loopFactor = loops - 1;
        const exponentBase = aCount - bCount;
        for (let k = 0; k <= loopFactor; k += 1) {
            const coefficient = (loopFactor % 2 === 0 ? 1 : -1) * binomial(loopFactor, k);
            const exponent = exponentBase + 4 * k - 2 * loopFactor;
            bracket.set(exponent, (bracket.get(exponent) ?? 0) + coefficient);
        }
    }
    const sign = writhe % 2 === 0 ? 1 : -1;
    const shift = -3 * writhe;
    const jones = new Map<number, number>();
    for (const [exponent, coefficient] of bracket) {
        jones.set(exponent + shift, (jones.get(exponent + shift) ?? 0) + sign * coefficient);
    }
    const clean = (map: Map<number, number>): Array<[number, number]> =>
        [...map.entries()].filter(([, value]) => value !== 0).sort((a, b) => a[0] - b[0]);
    return { bracket: clean(bracket), jones: clean(jones) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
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

describe("KauffmanBracket", () => {
    it("matches an independent state-sum oracle", () => {
        const input = mod.defaultInput as { pd: number[][]; writhe: number };
        const expected = oracle(input.pd, input.writhe);
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        expect(last?.meta["bracket"]).toEqual(expected.bracket);
        expect(last?.meta["jones"]).toEqual(expected.jones);
    });

    it("produces a trefoil Jones polynomial with V(1) = 1", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const jones = last?.meta["jones"] as Array<[number, number]>;
        // Every A exponent is a multiple of 4, so A = t^(-1/4) yields powers of t.
        jones.forEach(([exponent]) => {
            expect(Math.abs(exponent) % 4).toBe(0);
        });
        const inT = new Map<number, number>();
        for (const [exponent, coefficient] of jones) {
            inT.set(-exponent / 4, (inT.get(-exponent / 4) ?? 0) + coefficient);
        }
        const valueAtOne = [...inT.values()].reduce((sum, value) => sum + value, 0);
        expect(valueAtOne).toBe(1);
        const degree = Math.max(...[...inT.keys()].map((key) => Math.abs(key)));
        expect(degree).toBe(4);
    });

    it("gives the unknot the bracket 1", () => {
        const frames = [...mod.run({ pd: [], writhe: 0 })];
        const last = frames[frames.length - 1];
        expect(last?.meta["bracket"]).toEqual([[0, 1]]);
        expect(last?.meta["jones"]).toEqual([[0, 1]]);
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });
});
