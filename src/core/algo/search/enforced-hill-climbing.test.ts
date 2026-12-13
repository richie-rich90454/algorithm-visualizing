/**
 * enforced-hill-climbing.test.ts – Companion test for Enforced Hill Climbing.
 *
 * The oracle reimplements the move rules from the prose on the same graph:
 * climb to the best strictly better neighbor, otherwise jump to the nearest
 * better state found by breadth-first search. The module's sequence of states
 * must match it, and the heuristic must strictly decrease.
 */

import { describe, expect, it } from "vitest";
import mod from "./enforced-hill-climbing";

const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "E"],
    ["B", "F"],
    ["C", "D"],
    ["E", "F"],
    ["F", "D"],
    ["D", "G"],
];
const H: Record<string, number> = { A: 5, B: 3, C: 4, D: 2, E: 4, F: 3, G: 0 };

function neighbors(id: string): string[] {
    const out: string[] = [];
    for (const [from, to] of EDGES) {
        if (from === id) out.push(to);
        else if (to === id) out.push(from);
    }
    return out.sort((a, b) => a.localeCompare(b));
}

function bfs(start: string): string | null {
    const queue = [...neighbors(start)];
    const seen = new Set<string>([start, ...queue]);
    while (queue.length > 0) {
        const node = queue.shift() as string;
        if ((H[node] ?? 0) < (H[start] ?? 0)) return node;
        for (const next of neighbors(node)) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return null;
}

function referenceSequence(start: string): string[] {
    const sequence = [start];
    let current = start;
    let guard = 0;
    while (current !== "G" && guard < 20) {
        guard += 1;
        const improving = neighbors(current)
            .filter((next) => (H[next] ?? 0) < (H[current] ?? 0))
            .sort((a, b) => ((H[a] ?? 0) - (H[b] ?? 0)) || a.localeCompare(b));
        if (improving.length > 0) {
            current = improving[0] as string;
            sequence.push(current);
            continue;
        }
        const found = bfs(current);
        if (found === null) break;
        current = found;
        sequence.push(current);
    }
    return sequence;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function stateSequence(frames: ReturnType<typeof collect>): string[] {
    const raw = frames.map((frame) => String(frame.meta.current));
    return raw.filter((state, index) => index === 0 || state !== raw[index - 1]);
}

describe("EnforcedHillClimbing", () => {
    it("matches the reference walk and strictly decreases the heuristic", () => {
        const frames = collect(mod.defaultInput);
        const sequence = stateSequence(frames);
        expect(sequence).toEqual(referenceSequence("A"));
        for (let i = 1; i < sequence.length; i += 1) {
            expect(H[sequence[i] as string] ?? 0).toBeLessThan(H[sequence[i - 1] as string] ?? 0);
        }
        expect(sequence[sequence.length - 1]).toBe("G");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates from every start and is deterministic", () => {
        for (const node of ["A", "B", "C", "D", "E", "F", "G"]) {
            const frames = collect({ start: node });
            expect(frames.length).toBeGreaterThan(0);
            expect(frames.length).toBeLessThan(100);
            expect(JSON.stringify(collect({ start: node }))).toBe(JSON.stringify(frames));
        }
    });
});
