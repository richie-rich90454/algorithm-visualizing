/**
 * kneser-graph.test.ts - Independent KG(n,k) construction, brute-force
 * chromatic number, Lovász bound, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./kneser-graph";
import type { VisualFrame } from "@/types";

function combinations(n: number, k: number): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (start: number): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let i = start; i < n; i += 1) {
            current.push(i);
            walk(i + 1);
            current.pop();
        }
    };
    walk(0);
    return out;
}

function kneserAdjacency(n: number, k: number): number[][] {
    const subsets = combinations(n, k);
    const adjacency = subsets.map(() => [] as number[]);
    for (let i = 0; i < subsets.length; i += 1) {
        for (let j = i + 1; j < subsets.length; j += 1) {
            const disjoint = (subsets[i] as number[]).every(
                (x) => !(subsets[j] as number[]).includes(x),
            );
            if (disjoint) {
                adjacency[i]?.push(j);
                adjacency[j]?.push(i);
            }
        }
    }
    return adjacency;
}

function bruteChromaticNumber(adjacency: number[][]): number {
    const n = adjacency.length;
    if (n === 0) return 0;
    const color = new Array<number>(n).fill(0);
    const tryK = (k: number): boolean => {
        const assign = (index: number, used: number): boolean => {
            if (index === n) return true;
            for (let c = 0; c <= Math.min(used, k - 1); c += 1) {
                if ((adjacency[index] ?? []).some((j) => j < index && color[j] === c)) continue;
                color[index] = c;
                if (assign(index + 1, Math.max(used, c + 1))) return true;
            }
            return false;
        };
        return assign(0, 0);
    };
    for (let k = 1; k <= n; k += 1) if (tryK(k)) return k;
    return n;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Kneser Graph KG(n,k)", () => {
    it("matches an independent construction and brute-force chromatic number", () => {
        const cases: Array<[number, number]> = [
            [5, 2],
            [4, 1],
            [6, 2],
        ];
        for (const [n, k] of cases) {
            const frames = collect({ n, k });
            checkFrames(frames);
            const meta = frames.at(-1)!.meta;
            const adjacency = kneserAdjacency(n, k);
            const expectedEdges = adjacency.reduce((sum, list) => sum + list.length, 0) / 2;
            expect(Number(meta["vertexCount"])).toBe(combinations(n, k).length);
            expect(Number(meta["edgeCount"])).toBe(expectedEdges);
            expect(Number(meta["chromaticNumber"])).toBe(bruteChromaticNumber(adjacency));
            expect(Number(meta["chromaticNumber"])).toBe(n - 2 * k + 2);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
