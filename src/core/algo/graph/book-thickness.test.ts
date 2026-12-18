/**
 * book-thickness.test.ts – Minimum pages compared with exhaustive spine and
 * page enumeration on small graphs, plus frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./book-thickness";

const VALID = new Set([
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

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

function permutations<T>(items: T[]): T[][] {
    if (items.length <= 1) return [items.slice()];
    const result: T[][] = [];
    items.forEach((head, index) => {
        const rest = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const tail of permutations(rest)) result.push([head, ...tail]);
    });
    return result;
}

/** Independent oracle: smallest k over every spine order and every k-coloring. */
function referenceBookThickness(n: number, edges: Array<[number, number]>): number {
    const m = edges.length;
    if (m === 0) return 0;
    const vertices = Array.from({ length: n }, (_, i) => i);
    for (let pages = 1; pages <= m; pages += 1) {
        for (const order of permutations(vertices)) {
            const position = new Map(order.map((v, i) => [v, i]));
            const cross = (i: number, j: number): boolean => {
                const [a, b] = edges[i] as [number, number];
                const [c, d] = edges[j] as [number, number];
                if (a === c || a === d || b === c || b === d) return false;
                const pa = position.get(a) as number;
                const pb = position.get(b) as number;
                const pc = position.get(c) as number;
                const pd = position.get(d) as number;
                return (pa - pc) * (pa - pd) < 0 !== (pb - pc) * (pb - pd) < 0;
            };
            const total = pages ** m;
            for (let code = 0; code < total; code += 1) {
                const assignment: number[] = [];
                let rest = code;
                for (let i = 0; i < m; i += 1) {
                    assignment.push(rest % pages);
                    rest = Math.floor(rest / pages);
                }
                let ok = true;
                for (let i = 0; i < m && ok; i += 1) {
                    for (let j = i + 1; j < m; j += 1) {
                        if (assignment[i] === assignment[j] && cross(i, j)) {
                            ok = false;
                            break;
                        }
                    }
                }
                if (ok) return pages;
            }
        }
    }
    return m;
}

function graphFrom(n: number, edges: Array<[number, number]>): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) graph[`v${i}`] = [];
    for (const [u, v] of edges) {
        graph[`v${u}`]?.push(`v${v}`);
        graph[`v${v}`]?.push(`v${u}`);
    }
    return graph;
}

describe("Book Thickness", () => {
    it("matches brute force on small graphs", () => {
        const cases: Array<{ n: number; edges: Array<[number, number]> }> = [
            {
                n: 3,
                edges: [
                    [0, 1],
                    [1, 2],
                    [0, 2],
                ],
            },
            {
                n: 4,
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                    [3, 0],
                ],
            },
            {
                n: 4,
                edges: [
                    [0, 1],
                    [0, 2],
                    [0, 3],
                    [1, 2],
                    [1, 3],
                    [2, 3],
                ],
            },
            {
                n: 4,
                edges: [
                    [0, 1],
                    [1, 2],
                    [2, 3],
                    [3, 0],
                    [0, 2],
                ],
            },
        ];
        for (const { n, edges } of cases) {
            const frames = collect({ graph: graphFrom(n, edges) });
            checkFrames(frames);
            const final = frames[frames.length - 1];
            expect(final?.meta.bookThickness).toBe(referenceBookThickness(n, edges));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("certifies the final embedding: one page per crossing-free class", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        const spine = new Map<string, number>(
            final.entities.map((entity) => [entity.label, Number(entity.metadata.spine)]),
        );
        expect(spine.size).toBe(final.entities.length);
        const placed = final.edges.map((edge) => ({
            a: edge.sourceId.slice("node-".length),
            b: edge.targetId.slice("node-".length),
            page: String(edge.label),
        }));
        expect(new Set(placed.map((edge) => edge.page)).size).toBe(
            Number(final.meta.bookThickness),
        );
        for (let i = 0; i < placed.length; i += 1) {
            for (let j = i + 1; j < placed.length; j += 1) {
                const x = placed[i]!;
                const y = placed[j]!;
                if (x.page !== y.page) continue;
                if (x.a === y.a || x.a === y.b || x.b === y.a || x.b === y.b) continue;
                const pa = spine.get(x.a)!;
                const pb = spine.get(x.b)!;
                const pc = spine.get(y.a)!;
                const pd = spine.get(y.b)!;
                const cross = (pa - pc) * (pa - pd) < 0 !== (pb - pc) * (pb - pd) < 0;
                expect(cross).toBe(false);
            }
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
