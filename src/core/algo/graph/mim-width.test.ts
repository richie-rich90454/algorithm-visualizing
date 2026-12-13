/**
 * mim-width.test.ts – Property checks for the mim-width of an ordering.
 *
 * The oracle enumerates all induced subgraphs across each cut and keeps the
 * largest one that is a perfect matching, which is the definition of a maximum
 * induced matching.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mimWidth from "./mim-width";

const input = mimWidth.defaultInput as {
    graph: Record<string, string[]>;
    ordering: string[];
};

function combinations<T>(items: T[], size: number): T[][] {
    if (size === 0) {
        return [[]];
    }
    const result: T[][] = [];
    items.forEach((item, index) => {
        for (const rest of combinations(items.slice(index + 1), size - 1)) {
            result.push([item, ...rest]);
        }
    });
    return result;
}

function oracleForCut(left: string[], right: string[]): number {
    const neighbors = new Map<string, Set<string>>();
    for (const v of left) {
        neighbors.set(v, new Set());
    }
    for (const [u, raw] of Object.entries(input.graph)) {
        for (const v of raw) {
            if (left.includes(u) && right.includes(v)) {
                neighbors.get(u)?.add(v);
            }
            if (left.includes(v) && right.includes(u)) {
                neighbors.get(v)?.add(u);
            }
        }
    }
    const limit = Math.min(left.length, right.length);
    for (let size = limit; size > 0; size -= 1) {
        for (const xs of combinations(left, size)) {
            for (const ys of combinations(right, size)) {
                const ysSet = new Set(ys);
                const induced = xs.every((x) => {
                    const hit = [...(neighbors.get(x) ?? [])].filter((y) => ysSet.has(y));
                    return hit.length === 1;
                });
                const reverse = ys.every(
                    (y) => xs.filter((x) => neighbors.get(x)?.has(y)).length === 1,
                );
                if (induced && reverse) {
                    return size;
                }
            }
        }
    }
    return 0;
}

function oracle(): { perCut: number[]; best: number } {
    const perCut: number[] = [];
    for (let cut = 1; cut < input.ordering.length; cut += 1) {
        perCut.push(
            oracleForCut(input.ordering.slice(0, cut), input.ordering.slice(cut)),
        );
    }
    return { perCut, best: Math.max(0, ...perCut) };
}

function collect(custom: unknown = input): VisualFrame[] {
    return [...mimWidth.run(custom)];
}

describe("Mim-Width", () => {
    it("matches the exhaustive oracle on every cut", () => {
        const frames = collect();
        const expected = oracle();
        const perCut = frames
            .filter((frame) => typeof frame.meta.mim === "number")
            .map((frame) => frame.meta.mim as number);
        // Each cut reports its value twice (compute and update frames).
        const unique: number[] = [];
        for (let i = 0; i < perCut.length; i += 2) {
            unique.push(perCut[i] as number);
        }
        expect(unique).toEqual(expected.perCut);
        expect(frames.at(-1)?.meta.mimWidth).toBe(expected.best);
    });

    it("agrees with the oracle on another ordering", () => {
        const ordering = ["C", "A", "F", "B", "E", "D"];
        const frames = collect({ graph: input.graph, ordering });
        const perCut: number[] = [];
        for (let cut = 1; cut < ordering.length; cut += 1) {
            perCut.push(oracleForCut(ordering.slice(0, cut), ordering.slice(cut)));
        }
        expect(frames.at(-1)?.meta.mimWidth).toBe(Math.max(0, ...perCut));
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mimWidth.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((mimWidth.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(500);
        expect(JSON.stringify(frames)).toBe(JSON.stringify(collect()));
    });
});
