import { describe, expect, it } from "vitest";
import mod from "./markov-absorption-probability";
import type { VisualFrame } from "@/types";

type Transition = [string, string, number];

interface Input {
    states: string[];
    transitions: Transition[];
    absorbing: string[];
}

interface FrameMeta {
    probabilities?: number[][];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function oracleAbsorption(input: Input): {
    transient: string[];
    absorbing: string[];
    probabilities: number[][];
} {
    const absorbing = input.states.filter((state) => input.absorbing.includes(state));
    const transient = input.states.filter((state) => !absorbing.includes(state));
    const outgoing = new Map<string, Map<string, number>>(input.states.map((s) => [s, new Map()]));
    for (const [a, b, p] of input.transitions)
        outgoing.get(a)!.set(b, (outgoing.get(a)!.get(b) ?? 0) + p);
    for (const row of outgoing.values()) {
        const total = [...row.values()].reduce((sum, p) => sum + p, 0);
        if (total > 0) for (const [b, p] of row) row.set(b, p / total);
    }
    const probabilities = transient.map(() => new Array<number>(absorbing.length).fill(0));
    absorbing.forEach((target, t) => {
        const x = new Array<number>(transient.length).fill(0);
        for (let iteration = 0; iteration < 100000; iteration += 1) {
            const next = transient.map((state, i) => {
                let value = outgoing.get(state)!.get(target) ?? 0;
                transient.forEach((other, j) => {
                    value += (outgoing.get(state)!.get(other) ?? 0) * x[j]!;
                });
                void i;
                return value;
            });
            const delta = Math.max(...next.map((value, i) => Math.abs(value - x[i]!)));
            for (let i = 0; i < x.length; i += 1) x[i] = next[i]!;
            if (delta < 1e-14) break;
        }
        x.forEach((value, i) => {
            probabilities[i]![t] = value;
        });
    });
    return { transient, absorbing, probabilities };
}

describe("Absorption Probabilities (Markov Chain)", () => {
    it("matches an independent fixed-point oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const expected = oracleAbsorption(input);
        expect(meta.probabilities).toHaveLength(expected.transient.length);
        expected.probabilities.forEach((row, i) => {
            row.forEach((value, j) => {
                expect(meta.probabilities![i]![j]).toBeCloseTo(value, 8);
            });
        });
    });

    it("returns probability rows that sum to one", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        for (const row of meta.probabilities ?? []) {
            expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 8);
            for (const value of row) expect(value).toBeGreaterThanOrEqual(0);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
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
