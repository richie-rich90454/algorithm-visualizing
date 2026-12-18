/**
 * penneys-game.test.ts - Independent absorbing Markov chain oracle for every
 * pattern pair, complementarity, non-transitivity, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./penneys-game";
import type { VisualFrame } from "@/types";

type Transition = { kind: "A" } | { kind: "B" } | { kind: "state"; state: string };

/** Longest-suffix transition of the prefix automaton for two equal-length patterns. */
function transition(state: string, bit: string, a: string, b: string): Transition {
    const text = state + bit;
    if (text.endsWith(a)) return { kind: "A" };
    if (text.endsWith(b)) return { kind: "B" };
    for (let length = Math.min(text.length, a.length - 1); length >= 0; length -= 1) {
        const suffix = text.slice(text.length - length);
        if (a.startsWith(suffix) || b.startsWith(suffix)) return { kind: "state", state: suffix };
    }
    return { kind: "state", state: "" };
}

/** Absorbing Markov chain solved by value iteration, independent of Conway's formula. */
function markovProbability(a: string, b: string): number {
    if (a === b) return 0.5;
    const states = new Set<string>([""]);
    for (let length = 1; length < a.length; length += 1) {
        states.add(a.slice(0, length));
        states.add(b.slice(0, length));
    }
    let values = new Map<string, number>([...states].map((state) => [state, 0.5]));
    for (let iteration = 0; iteration < 5000; iteration += 1) {
        const next = new Map<string, number>();
        let delta = 0;
        for (const state of states) {
            let total = 0;
            for (const bit of ["H", "T"]) {
                const target = transition(state, bit, a, b);
                total +=
                    target.kind === "A"
                        ? 1
                        : target.kind === "B"
                          ? 0
                          : (values.get(target.state) ?? 0.5);
            }
            const value = total / 2;
            delta = Math.max(delta, Math.abs(value - (values.get(state) ?? 0)));
            next.set(state, value);
        }
        values = next;
        if (delta < 1e-15) break;
    }
    return values.get("") ?? 0.5;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(
            frame.entities.every((entity) => entity.type === "cell" || entity.type === "character"),
        ).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(Number.isFinite(Number(entity.metadata["row"]))).toBe(true);
            expect(Number.isFinite(Number(entity.metadata["col"]))).toBe(true);
        }
    });
}

describe("PenneysGame", () => {
    const input = mod.defaultInput as { patternA: string; patternB: string };

    it("matches an absorbing Markov chain for every pattern pair of length three", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const table = frames.find((frame) => Array.isArray(frame.meta["matrix"]));
        expect(table).toBeDefined();
        const patterns = table?.meta["patterns"] as string[];
        const matrix = table?.meta["matrix"] as number[][];
        expect(patterns.length).toBe(8);
        for (let i = 0; i < patterns.length; i += 1) {
            for (let j = 0; j < patterns.length; j += 1) {
                const expected = markovProbability(patterns[i] as string, patterns[j] as string);
                expect(matrix[i]?.[j]).toBeCloseTo(expected, 9);
                expect(matrix[j]?.[i] ?? 0).toBeCloseTo(1 - expected, 9);
            }
        }
    });

    it("matches the Markov oracle for several specific pairs", () => {
        for (const [a, b] of [
            ["HHH", "THH"],
            ["HTT", "TTH"],
            ["HTH", "HHH"],
            ["TTTT", "HTTT"],
            ["HHT", "THT"],
        ]) {
            const frames = [...mod.run({ patternA: a, patternB: b })];
            checkFrames(frames);
            const probabilityFrame = frames.find(
                (frame) => typeof frame.meta["probability"] === "number",
            );
            expect(Number(probabilityFrame?.meta["probability"])).toBeCloseTo(
                markovProbability(a, b),
                9,
            );
        }
    });

    it("shows that every length-three pattern has a counter", () => {
        const frames = [...mod.run(input)];
        const table = frames.find((frame) => Array.isArray(frame.meta["matrix"]));
        const patterns = table?.meta["patterns"] as string[];
        const matrix = table?.meta["matrix"] as number[][];
        for (let i = 0; i < patterns.length; i += 1) {
            const beaten = patterns.some((_, j) => j !== i && (matrix[j]?.[i] ?? 0) > 0.5);
            expect(beaten).toBe(true);
        }
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect(final["everyPatternBeat"]).toBe(true);
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
