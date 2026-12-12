/**
 * micali-vazirani.test.ts – Tests for Micali-Vazirani maximum matching.
 */

import { describe, expect, it } from "vitest";
import micaliVazirani from "./micali-vazirani";
import type { VisualFrame } from "@/types";

function collect(input: unknown = micaliVazirani.defaultInput): VisualFrame[] {
    return [...micaliVazirani.run(input)];
}

const bitIndex = (value: number): number => 31 - Math.clz32(value);

/** Independent exhaustive maximum matching over vertex subsets. */
function bruteForce(vertices: string[], edges: Array<[string, string]>): number {
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const adj = new Array<number>(n).fill(0);
    for (const [a, b] of edges) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined) {
            continue;
        }
        adj[u] = (adj[u] ?? 0) | (1 << v);
        adj[v] = (adj[v] ?? 0) | (1 << u);
    }
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) {
            return 0;
        }
        const cached = memo.get(mask);
        if (cached !== undefined) {
            return cached;
        }
        const v = bitIndex(mask & -mask);
        let best = solve(mask & ~(1 << v));
        let candidates = (adj[v] ?? 0) & mask & ~(1 << v);
        while (candidates !== 0) {
            const u = bitIndex(candidates & -candidates);
            candidates &= candidates - 1;
            best = Math.max(best, 1 + solve(mask & ~(1 << v) & ~(1 << u)));
        }
        memo.set(mask, best);
        return best;
    };
    return solve((1 << n) - 1);
}

describe("Micali-Vazirani matching", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(verticesCount());
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(micaliVazirani.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect().map((f) => f.codeLineNumber));
        for (let i = 0; i < (micaliVazirani.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i), `pseudocode line ${i} is never shown`).toBe(true);
        }
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("matches the brute-force maximum on several graphs", () => {
        const cases: Array<{ vertices: string[]; edges: Array<[string, string]> }> = [
            {
                vertices: ["A", "B", "C", "D", "E", "F"],
                edges: [
                    ["A", "B"],
                    ["A", "C"],
                    ["B", "C"],
                    ["C", "D"],
                    ["D", "E"],
                    ["D", "F"],
                    ["E", "F"],
                ],
            },
            { vertices: ["A", "B", "C"], edges: [["A", "B"], ["B", "C"], ["C", "A"]] },
            {
                vertices: ["A", "B", "C", "D", "E"],
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                    ["D", "E"],
                    ["E", "A"],
                ],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B"],
                    ["A", "C"],
                    ["B", "C"],
                    ["C", "D"],
                ],
            },
            { vertices: ["A", "B", "C", "D"], edges: [["A", "B"], ["C", "D"]] },
            { vertices: ["A", "B", "C"], edges: [] },
        ];
        for (const c of cases) {
            const last = collect(c).at(-1);
            expect(last?.meta.matching, JSON.stringify(c.edges)).toBe(
                bruteForce(c.vertices, c.edges),
            );
        }
    });
});

function verticesCount(): number {
    return (micaliVazirani.defaultInput as { vertices: string[] }).vertices.length;
}
