/**
 * shape-context-matching.test.ts – Permutation validity, brute-force optimality, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./shape-context-matching";

type Pt = [number, number];

function frames(input: unknown = mod.defaultInput) {
    return Array.from(mod.run(input));
}

function result(input: unknown = mod.defaultInput): { match: number[]; totalCost: number; costMatrix: number[][] } {
    const all = frames(input);
    const last = all[all.length - 1];
    return {
        match: (last?.meta.match as number[]) ?? [],
        totalCost: Number(last?.meta.totalCost),
        costMatrix: (last?.meta.costMatrix as number[][]) ?? [],
    };
}

function permutations(n: number): number[][] {
    const out: number[][] = [];
    const current = Array.from({ length: n }, (_, i) => i);
    const generate = (k: number) => {
        if (k === n) {
            out.push([...current]);
            return;
        }
        for (let i = k; i < n; i += 1) {
            [current[k], current[i]] = [current[i] as number, current[k] as number];
            generate(k + 1);
            [current[k], current[i]] = [current[i] as number, current[k] as number];
        }
    };
    generate(0);
    return out;
}

function bruteForce(cost: number[][]): number {
    let best = Number.POSITIVE_INFINITY;
    for (const perm of permutations(cost.length)) {
        let sum = 0;
        for (let i = 0; i < perm.length; i += 1) sum += cost[i]?.[perm[i] as number] ?? 0;
        best = Math.min(best, sum);
    }
    return best;
}

describe("ShapeContextMatching", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(5);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(frames().map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("returns a permutation with a consistent total cost", () => {
        const { match, totalCost, costMatrix } = result();
        expect(match.length).toBe(costMatrix.length);
        expect([...match].sort((x, y) => x - y)).toEqual(Array.from({ length: match.length }, (_, i) => i));
        let sum = 0;
        for (let i = 0; i < match.length; i += 1) sum += costMatrix[i]?.[match[i] as number] ?? 0;
        expect(totalCost).toBeCloseTo(sum, 12);
    });

    it("matches the brute-force optimum", () => {
        const { totalCost, costMatrix } = result();
        expect(totalCost).toBeCloseTo(bruteForce(costMatrix), 12);
    });

    it("gives zero total cost for two copies of the same set", () => {
        const points: Pt[] = [
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 1],
            [0, 2],
            [1, 2],
            [2, 1],
        ];
        const { totalCost, match, costMatrix } = result({ pointsA: points, pointsB: points });
        expect(totalCost).toBeCloseTo(0, 12);
        for (let i = 0; i < match.length; i += 1) {
            expect(costMatrix[i]?.[match[i] as number] ?? 0).toBeCloseTo(0, 12);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
