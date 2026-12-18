/**
 * karp-miller-coverability.test.ts – Oracle-based tests for Karp-Miller.
 */

import { describe, expect, it } from "vitest";
import karpMiller from "./karp-miller-coverability";
import type { VisualFrame } from "@/types";

// The documented default net, restated here so the oracles do not depend on
// the module's internals.
const INITIAL = [1, 0, 0];
const TRANSITIONS = [
    { input: [1, 0, 0], output: [0, 1, 0] },
    { input: [0, 1, 0], output: [1, 0, 0] },
    { input: [0, 1, 0], output: [0, 1, 1] },
];

function key(marking: number[]): string {
    return marking.join(",");
}

/** Independent oracle: bounded explicit-state BFS for a positive witness. */
function boundedReachable(limit: number): number[][] {
    const seen = new Map<string, number[]>([[key(INITIAL), INITIAL]]);
    const queue: number[][] = [[...INITIAL]];
    while (queue.length > 0) {
        const marking = queue.shift() as number[];
        for (const transition of TRANSITIONS) {
            if (!transition.input.every((need, index) => (marking[index] ?? 0) >= need)) continue;
            const next = marking.map(
                (value, index) =>
                    value - (transition.input[index] ?? 0) + (transition.output[index] ?? 0),
            );
            if (next.some((value) => value > limit)) continue;
            if (!seen.has(key(next))) {
                seen.set(key(next), next);
                queue.push(next);
            }
        }
    }
    return [...seen.values()];
}

function covers(marking: number[], target: number[]): boolean {
    return target.every((need, index) => (marking[index] ?? 0) >= need);
}

function collect(input: unknown): VisualFrame[] {
    return [...karpMiller.run(input)];
}

describe("KarpMillerCoverability", () => {
    it("reports a coverable target that bounded BFS can witness", () => {
        const target = [0, 0, 1];
        const witness = boundedReachable(3).some((marking) => covers(marking, target));
        expect(witness).toBe(true);
        const last = collect({ target }).at(-1) as VisualFrame;
        expect(last.meta.coverable).toBe(true);
    });

    it("reports a non-coverable target justified by a linear invariant", () => {
        const target = [2, 0, 0];
        // w = (1,1,0) is preserved by every transition and starts at 1 < 2.
        const w = [1, 1, 0];
        const dot = (a: number[], b: number[]): number =>
            a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
        for (const transition of TRANSITIONS) {
            const delta = transition.output.map(
                (value, index) => value - (transition.input[index] ?? 0),
            );
            expect(dot(w, delta)).toBe(0);
        }
        expect(dot(w, INITIAL)).toBeLessThan(dot(w, target));
        const last = collect({ target }).at(-1) as VisualFrame;
        expect(last.meta.coverable).toBe(false);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(karpMiller.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("tree");
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(karpMiller.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line in the default run", () => {
        const used = new Set(collect(karpMiller.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (karpMiller.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(karpMiller.defaultInput);
        const second = collect(karpMiller.defaultInput);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles malformed input without throwing", () => {
        expect(() => collect(null)).not.toThrow();
        expect(() => collect({ target: "nope" })).not.toThrow();
    });
});
