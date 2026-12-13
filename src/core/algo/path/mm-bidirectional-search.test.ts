/**
 * mm-bidirectional-search.test.ts – Independent Dijkstra oracle, frame shape,
 * pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mm-bidirectional-search";

const DEFAULT_GRAPH: Record<string, Array<[string, number]>> = {
    A: [
        ["B", 4],
        ["C", 2],
    ],
    B: [
        ["D", 5],
        ["E", 3],
    ],
    C: [
        ["B", 1],
        ["D", 8],
    ],
    D: [
        ["E", 2],
        ["F", 6],
    ],
    E: [["F", 1]],
    F: [],
};

/** Plain Dijkstra, written independently of the module. */
function dijkstra(
    graph: Record<string, Array<[string, number]>>,
    start: string,
    target: string,
): number {
    const vertices = new Set<string>([...Object.keys(graph)]);
    for (const out of Object.values(graph)) {
        for (const [v] of out) {
            vertices.add(v);
        }
    }
    const dist = new Map<string, number>([...vertices].map((v) => [v, Infinity]));
    const done = new Set<string>();
    dist.set(start, 0);
    for (;;) {
        let u = "";
        let best = Infinity;
        for (const [v, d] of dist) {
            if (!done.has(v) && d < best) {
                best = d;
                u = v;
            }
        }
        if (u === "") {
            break;
        }
        done.add(u);
        for (const [v, weight] of graph[u] ?? []) {
            if (best + weight < (dist.get(v) ?? Infinity)) {
                dist.set(v, best + weight);
            }
        }
    }
    return dist.get(target) ?? Infinity;
}

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 2000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("MM Bidirectional Search", () => {
    it("finds the optimal cost on the default graph with admissible heuristics", () => {
        const expected = dijkstra(DEFAULT_GRAPH, "A", "F");
        const final = drain(mod.defaultInput).at(-1)!;
        expect(expected).toBe(7);
        expect(final.meta.U).toBe(expected);
    });

    it("finds the optimal cost with zero heuristics on another graph", () => {
        const graph: Record<string, Array<[string, number]>> = {
            s: [
                ["a", 1],
                ["b", 4],
            ],
            a: [
                ["b", 1],
                ["c", 5],
            ],
            b: [["c", 1]],
            c: [],
            d: [["c", 2]],
        };
        const expected = dijkstra(graph, "s", "c");
        const frames = drain({ graph, start: "s", target: "c" });
        expect(frames.at(-1)!.meta.U).toBe(expected);
        expect(expected).toBe(3);
    });

    it("reports no path when the target is unreachable", () => {
        const frames = drain({ graph: { A: [], B: [] }, start: "A", target: "B" });
        expect(frames.at(-1)!.meta.U).toBe(-1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("graph");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
