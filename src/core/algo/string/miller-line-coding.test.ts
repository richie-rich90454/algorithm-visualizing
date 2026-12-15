/**
 * miller-line-coding.test.ts – Transition-count oracle, round trip, frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import miller from "./miller-line-coding";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 5000) throw new Error("generator did not terminate");
    }
    return frames;
}

/**
 * Independent oracle: build the waveform by counting transitions before each
 * half cell instead of simulating the encoder's level variable.
 */
function oracleHalves(bits: string): number[] {
    const transitions = new Set<number>();
    for (let i = 0; i < bits.length; i += 1) {
        if (bits[i] === "1") transitions.add(2 * i + 1);
        if (bits[i] === "0" && i + 1 < bits.length && bits[i + 1] === "0") {
            transitions.add(2 * i + 2);
        }
    }
    const halves: number[] = [];
    for (let h = 0; h < 2 * bits.length; h += 1) {
        let level = 0;
        for (const t of transitions) if (t <= h) level ^= 1;
        halves.push(level);
    }
    return halves;
}

describe("Miller Line Coding", () => {
    for (const bits of ["1", "0", "10", "00", "11", "10110010", "000000", "111111", "01001101"]) {
        it(`matches the transition oracle for ${bits}`, () => {
            const frames = collect(miller.run({ bits }));
            const halves = String(frames[frames.length - 1]?.meta["halves"]);
            expect(halves).toBe(oracleHalves(bits).join(""));
            expect(frames[frames.length - 1]?.meta["decoded"]).toBe(bits);
        });
    }

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(miller.run(miller.defaultInput));
        const lineCount = miller.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = miller.run(miller.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(miller.run(miller.defaultInput)))).toBe(
            JSON.stringify(collect(miller.run(miller.defaultInput))),
        );
    });
});
