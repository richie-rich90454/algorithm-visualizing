import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import maximumCutExact from "./maximum-cut-exact";

const VALID_STATES = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function referenceMaxCut(n: number, edges: Array<[number, number]>): number {
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let cut = 0;
        for (const [u, v] of edges) {
            if (((mask >> u) & 1) !== ((mask >> v) & 1)) {
                cut += 1;
            }
        }
        best = Math.max(best, cut);
    }
    return best;
}

function graphFrom(n: number, edges: Array<[number, number]>): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) {
        graph[`v${i}`] = [];
    }
    for (const [u, v] of edges) {
        graph[`v${u}`]?.push(`v${v}`);
        graph[`v${v}`]?.push(`v${u}`);
    }
    return graph;
}

function collect(input: unknown): VisualFrame[] {
    return [...maximumCutExact.run(input)];
}

describe("Exact Maximum Cut", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 31415;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 2 + (rand() % 7);
            const edges: Array<[number, number]> = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([u, v]);
                    }
                }
            }
            const frames = collect({ graph: graphFrom(n, edges) });
            expect(frames[frames.length - 1]?.meta.maxCut).toBe(referenceMaxCut(n, edges));
        }
    });

    it("recovers the known values for complete graphs and odd cycles", () => {
        const k5: Array<[number, number]> = [];
        for (let u = 0; u < 5; u += 1) {
            for (let v = u + 1; v < 5; v += 1) {
                k5.push([u, v]);
            }
        }
        const c5: Array<[number, number]> = [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 0],
        ];
        expect(collect({ graph: graphFrom(5, k5) }).pop()?.meta.maxCut).toBe(6);
        expect(collect({ graph: graphFrom(5, c5) }).pop()?.meta.maxCut).toBe(4);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(maximumCutExact.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(maximumCutExact.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(maximumCutExact.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(maximumCutExact.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(maximumCutExact.defaultInput))).toBe(
            JSON.stringify(collect(maximumCutExact.defaultInput)),
        );
    });
});
