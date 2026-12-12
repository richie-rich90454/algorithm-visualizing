/**
 * dynamic-markov-coding.test.ts - Independent map-based DMC oracle, count
 * conservation, compression property, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dynamic-markov-coding";
import type { VisualFrame } from "@/types";

interface Input {
    bits: string;
    threshold: number;
    maxStates: number;
}

interface RefState {
    next: [number, number];
    counts: [number, number];
}

/** Independent reimplementation keyed by a map of state records. */
function reference({ bits, threshold, maxStates }: Input): { codeLength: number; stateCount: number; clones: number } {
    const states = new Map<number, RefState>([[0, { next: [0, 0], counts: [0, 0] }]]);
    const visits = new Map<number, number>([[0, 0]]);
    let current = 0;
    let codeLength = 0;
    let clones = 0;
    for (const ch of bits) {
        const bit = ch === "1" ? 1 : 0;
        const state = states.get(current)!;
        const p1 = (state.counts[1] + 0.5) / (state.counts[0] + state.counts[1] + 1);
        codeLength += -Math.log2(bit === 1 ? p1 : 1 - p1);
        state.counts[bit] += 1;
        const target = state.next[bit];
        visits.set(target, (visits.get(target) ?? 0) + 1);
        current = target;
        if ((visits.get(target) ?? 0) >= threshold && states.size < maxStates) {
            const original = states.get(target)!;
            const clone: RefState = {
                next: [original.next[0], original.next[1]],
                counts: [Math.floor(original.counts[0] / 2), Math.floor(original.counts[1] / 2)],
            };
            original.counts = [
                original.counts[0] - clone.counts[0],
                original.counts[1] - clone.counts[1],
            ];
            const id = states.size;
            states.set(id, clone);
            visits.set(id, 0);
            state.next[bit] = id;
            visits.set(target, 0);
            clones += 1;
            current = id;
        }
    }
    return { codeLength, stateCount: states.size, clones };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Dynamic Markov Coding", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent model on code length, states, and clones", () => {
        const frames = collect(input);
        const last = frames.at(-1)!;
        const expected = reference(input);
        expect(Number(last.meta["codeLength"])).toBeCloseTo(expected.codeLength, 5);
        expect(Number(last.meta["stateCount"])).toBe(expected.stateCount);
        expect(Number(last.meta["clones"])).toBe(expected.clones);
    });

    it("conserves the total counts, one per encoded bit", () => {
        const last = collect(input).at(-1)!;
        const graph = last.meta["graph"] as string[];
        let total = 0;
        for (const entry of graph) {
            const match = /c(\d+)\/(\d+)$/.exec(entry);
            expect(match).not.toBeNull();
            total += Number(match![1]) + Number(match![2]);
        }
        expect(total).toBe(input.bits.length);
    });

    it("compresses a repetitive source below one bit per symbol", () => {
        const repetitive = "0".repeat(32);
        const last = collect({ ...input, bits: repetitive }).at(-1)!;
        expect(Number(last.meta["codeLength"])).toBeLessThan(repetitive.length);
    });

    it("never exceeds the state cap", () => {
        const frames = collect({ ...input, maxStates: 6 });
        for (const frame of frames) {
            expect(Number(frame.meta["stateCount"])).toBeLessThanOrEqual(6);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(Number(frame.meta["stateCount"]));
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
