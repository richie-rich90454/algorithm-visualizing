/**
 * odd-girth-bfs.test.ts - Independent cycle-enumeration oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./odd-girth-bfs";
import type { VisualFrame } from "@/types";

type Edges = Array<[string, string]>;

function adjacencyOf(edges: Edges): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const [a, b] of edges) {
        if (!map.has(a)) map.set(a, []);
        if (!map.has(b)) map.set(b, []);
        map.get(a)!.push(b);
        map.get(b)!.push(a);
    }
    for (const list of map.values()) list.sort();
    return map;
}

/** Independent oracle: enumerate simple cycles and keep the shortest odd one. */
function oracleOddGirth(edges: Edges): number | null {
    const adjacency = adjacencyOf(edges);
    const labels = [...adjacency.keys()].sort();
    let best = Number.POSITIVE_INFINITY;
    for (const start of labels) {
        const path = [start];
        const visited = new Set([start]);
        const dfs = (current: string): void => {
            for (const next of adjacency.get(current) ?? []) {
                if (next === start) {
                    if (path.length >= 3 && path.length % 2 === 1) {
                        best = Math.min(best, path.length);
                    }
                } else if (!visited.has(next) && next > start) {
                    visited.add(next);
                    path.push(next);
                    dfs(next);
                    path.pop();
                    visited.delete(next);
                }
            }
        };
        dfs(start);
    }
    return Number.isFinite(best) ? best : null;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Odd Girth BFS", () => {
    it("matches the shortest odd cycle for several graphs", () => {
        const graphs: Edges[] = [
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "E"],
                ["E", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "A"],
                ["C", "D"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "E"],
                ["E", "F"],
                ["F", "G"],
                ["G", "A"],
            ],
            [
                ["A", "B"],
                ["B", "C"],
                ["C", "D"],
                ["D", "A"],
                ["A", "C"],
            ],
        ];
        for (const edges of graphs) {
            const frames = collect({ edges });
            const last = frames.at(-1)!;
            expect(last.meta["oddGirth"]).toBe(oracleOddGirth(edges));
            expect(last.meta["bipartite"]).toBe(oracleOddGirth(edges) === null);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
