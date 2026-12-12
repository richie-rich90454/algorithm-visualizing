/**
 * symbolic-bdd-search.test.ts – Oracle-based tests for Symbolic BDD Search.
 */

import { describe, expect, it } from "vitest";
import symbolic from "./symbolic-bdd-search";
import type { VisualFrame } from "@/types";

const EDGES: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 0],
    [1, 3],
    [2, 4],
];

/** Independent oracle: ordinary explicit-state breadth-first search. */
function bfs(initial: number): number[] {
    const seen = new Set<number>([initial]);
    const queue: number[] = [initial];
    while (queue.length > 0) {
        const state = queue.shift() as number;
        for (const [from, to] of EDGES) {
            if (from === state && !seen.has(to)) {
                seen.add(to);
                queue.push(to);
            }
        }
    }
    return [...seen].sort((a, b) => a - b);
}

function collect(input: unknown): VisualFrame[] {
    return [...symbolic.run(input)];
}

describe("SymbolicBDDSearch", () => {
    it("agrees with explicit BFS on the default initial state", () => {
        const last = collect(symbolic.defaultInput).at(-1) as VisualFrame;
        expect(last.meta.reachable).toEqual(bfs(0));
    });

    it("agrees with BFS from other initial states", () => {
        for (const initial of [1, 3, 6, 7]) {
            const last = collect({ initial }).at(-1) as VisualFrame;
            expect(last.meta.reachable, `initial ${initial}`).toEqual(bfs(initial));
        }
    });

    it("actually builds a non-trivial BDD", () => {
        const frames = collect(symbolic.defaultInput);
        const maxNodes = Math.max(...frames.map((frame) => Number(frame.meta.bddNodes)));
        expect(maxNodes).toBeGreaterThan(0);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(symbolic.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(symbolic.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(collect(symbolic.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (symbolic.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(symbolic.defaultInput);
        const second = collect(symbolic.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ initial: "nope" })).not.toThrow();
        expect(() => collect({ initial: 99 })).not.toThrow();
    });
});
