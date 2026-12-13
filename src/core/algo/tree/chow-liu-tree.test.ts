/**
 * chow-liu-tree.test.ts - checks for the Chow-Liu dependency tree.
 */

import { describe, expect, it } from "vitest";
import module from "./chow-liu-tree";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: Array<{ sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const VARIABLES = ["A", "B", "C", "D"];
const SAMPLES = [
    [0, 0, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
    [1, 1, 0, 0],
    [1, 1, 1, 0],
    [1, 1, 0, 1],
    [0, 0, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 1],
    [1, 1, 0, 0],
];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function mi(xs: number[], ys: number[]): number {
    const n = xs.length;
    const joint = new Map<string, number>();
    const px = new Map<number, number>();
    const py = new Map<number, number>();
    for (let i = 0; i < n; i += 1) {
        const x = xs[i] as number;
        const y = ys[i] as number;
        joint.set(`${x},${y}`, (joint.get(`${x},${y}`) ?? 0) + 1);
        px.set(x, (px.get(x) ?? 0) + 1);
        py.set(y, (py.get(y) ?? 0) + 1);
    }
    let total = 0;
    for (const [key, count] of joint) {
        const [x, y] = key.split(",").map(Number) as [number, number];
        const pxy = count / n;
        total += pxy * Math.log2(pxy / (((px.get(x) ?? 0) / n) * ((py.get(y) ?? 0) / n)));
    }
    return total;
}

/** Independent oracle: enumerate every spanning tree of K4 and keep the best. */
function bestSpanningTreeWeight(): number {
    const columns = VARIABLES.map((_, index) => SAMPLES.map((row) => row[index] as number));
    const weights = new Map<string, number>();
    for (let u = 0; u < VARIABLES.length; u += 1) {
        for (let v = u + 1; v < VARIABLES.length; v += 1) {
            weights.set(`${u}-${v}`, mi(columns[u] as number[], columns[v] as number[]));
        }
    }
    const all: Array<[number, number]> = [];
    for (let u = 0; u < VARIABLES.length; u += 1) {
        for (let v = u + 1; v < VARIABLES.length; v += 1) {
            all.push([u, v]);
        }
    }
    let best = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < all.length; i += 1) {
        for (let j = i + 1; j < all.length; j += 1) {
            for (let k = j + 1; k < all.length; k += 1) {
                const chosen = [all[i], all[j], all[k]] as Array<[number, number]>;
                const parent = [0, 1, 2, 3];
                const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
                let ok = true;
                for (const [u, v] of chosen) {
                    const ru = find(u);
                    const rv = find(v);
                    if (ru === rv) {
                        ok = false;
                        break;
                    }
                    parent[rv] = ru;
                }
                if (!ok) {
                    continue;
                }
                const weight = chosen.reduce((sum, [u, v]) => sum + (weights.get(`${u}-${v}`) ?? 0), 0);
                best = Math.max(best, weight);
            }
        }
    }
    return best;
}

describe("ChowLiuTree", () => {
    it("matches an independent brute-force maximum spanning tree", () => {
        const expected = bestSpanningTreeWeight();
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.total as number).toBeCloseTo(expected, 9);
        expect((last.meta.edges as string[]).length).toBe(VARIABLES.length - 1);
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
