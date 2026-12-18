/**
 * count-shortest-paths.test.ts – Property checks.
 *
 * Enumerates all simple paths on small graphs and compares the shortest-path
 * count and distance with the module's report.
 */

import { describe, expect, it } from "vitest";
import countShortestPaths from "./count-shortest-paths";

function collect(input: unknown) {
    return [...countShortestPaths.run(input)];
}

function bruteForce(
    graph: Record<string, Array<[string, number]>>,
    source: string,
    target: string,
) {
    let best = Infinity;
    let ways = 0;
    const walk = (u: string, distance: number, seen: Set<string>): void => {
        if (u === target) {
            if (distance < best) {
                best = distance;
                ways = 1;
            } else if (distance === best) {
                ways += 1;
            }
            return;
        }
        for (const [v, w] of graph[u] ?? []) {
            if (seen.has(v)) continue;
            seen.add(v);
            walk(v, distance + w, seen);
            seen.delete(v);
        }
    };
    walk(source, 0, new Set([source]));
    return { distance: best, ways };
}

describe("CountShortestPaths", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(countShortestPaths.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            const pseudo = countShortestPaths.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(countShortestPaths.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = countShortestPaths.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("matches exhaustive path enumeration on small graphs", () => {
        const graphs: Array<Record<string, Array<[string, number]>>> = [
            {
                A: [
                    ["B", 2],
                    ["C", 1],
                ],
                B: [["D", 1]],
                C: [
                    ["B", 1],
                    ["D", 4],
                ],
                D: [],
            },
            {
                S: [
                    ["A", 1],
                    ["B", 1],
                ],
                A: [["T", 2]],
                B: [["T", 2]],
                T: [],
            },
            {
                P: [
                    ["Q", 3],
                    ["R", 1],
                ],
                Q: [
                    ["R", 1],
                    ["S", 2],
                ],
                R: [["S", 4]],
                S: [],
            },
            // Zero-weight tie: C settles before B, but B is also a predecessor of C.
            {
                A: [
                    ["C", 0],
                    ["B", 0],
                ],
                C: [["D", 1]],
                B: [["C", 0]],
                D: [],
            },
        ];
        for (const graph of graphs) {
            const vertices = Object.keys(graph);
            const source = vertices[0] as string;
            const target = vertices[vertices.length - 1] as string;
            const expected = bruteForce(graph, source, target);
            const frames = collect({ graph, source, target });
            const last = frames[frames.length - 1];
            expect(last?.meta.distance).toBe(expected.distance);
            expect(last?.meta.paths).toBe(expected.ways);
        }
    });

    it("reports zero paths when the target is unreachable", () => {
        const frames = collect({
            graph: { A: [["B", 1]], B: [], C: [] },
            source: "A",
            target: "C",
        });
        const last = frames[frames.length - 1];
        expect(last?.meta.paths).toBe(0);
        expect(last?.meta.distance).toBe(Infinity);
    });

    it("is deterministic for the same input", () => {
        const first = collect(countShortestPaths.defaultInput);
        const second = collect(countShortestPaths.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
    });
});
