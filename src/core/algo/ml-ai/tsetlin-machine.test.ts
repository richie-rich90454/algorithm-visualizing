/**
 * tsetlin-machine.test.ts - Independent vote and accuracy oracle, state bounds, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tsetlin-machine";
import type { VisualFrame } from "@/types";

interface Example {
    x: number[];
    y: number;
}

interface Input {
    examples: Example[];
    positiveClauses: number;
    negativeClauses: number;
    threshold: number;
    epochs: number;
    seed: number;
}

/** Recompute clause firing and the vote from stored states. */
function voteFromStates(states: number[][], threshold: number, x: number[], positive: number): { pos: number; neg: number; vote: number } {
    let pos = 0;
    let neg = 0;
    states.forEach((row, index) => {
        const fired = row.every((state, i) => state <= threshold || (x[i] ?? 0) === 1);
        if (fired) {
            if (index < positive) pos += 1;
            else neg += 1;
        }
    });
    return { pos, neg, vote: pos - neg };
}

function checkFrames(frames: VisualFrame[], threshold: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const states = frame.meta["clauseStates"];
        if (Array.isArray(states)) {
            for (const row of states) {
                expect(Array.isArray(row)).toBe(true);
                for (const state of row as number[]) {
                    expect(state).toBeGreaterThanOrEqual(1);
                    expect(state).toBeLessThanOrEqual(2 * threshold);
                }
            }
        }
    });
}

describe("Tsetlin Machine", () => {
    it("recomputes every reported vote from the automaton states", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.threshold);
        for (const frame of frames) {
            const states = frame.meta["clauseStates"] as number[][] | undefined;
            const x = frame.meta["x"] as number[] | undefined;
            const vote = frame.meta["vote"];
            if (!states || !x || typeof vote !== "number") continue;
            const expected = voteFromStates(states, input.threshold, x, input.positiveClauses);
            expect(vote).toBe(expected.vote);
        }
    });

    it("agrees with an independent classification of the final clauses", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const states = final?.["clauseStates"] as number[][];
        const threshold = Number(final?.["threshold"]);
        let correct = 0;
        for (const example of input.examples) {
            const { vote } = voteFromStates(states, threshold, example.x, input.positiveClauses);
            if ((vote > 0 ? 1 : 0) === example.y) correct += 1;
        }
        expect(Number(final?.["accuracy"])).toBeCloseTo(correct / input.examples.length, 12);
    });

    it("references every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const used = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
