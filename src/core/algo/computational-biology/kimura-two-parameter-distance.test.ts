/**
 * kimura-two-parameter-distance.test.ts - Independent purine/pyrimidine count
 * and closed form, analytic special cases, saturation guard, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kimura-two-parameter-distance";

interface Input {
    sequenceA: string;
    sequenceB: string;
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent count: a difference is transitional when both bases are purines or both pyrimidines. */
function oracle(a: string, b: string): { transitions: number; transversions: number; distance: number; saturated: boolean } {
    const purine = (base: string): boolean => base === "A" || base === "G";
    const n = Math.min(a.length, b.length);
    let transitions = 0;
    let transversions = 0;
    for (let index = 0; index < n; index += 1) {
        const left = a[index] as string;
        const right = b[index] as string;
        if (left === right) continue;
        if (purine(left) === purine(right)) transitions += 1;
        else transversions += 1;
    }
    const p = n > 0 ? transitions / n : 0;
    const q = n > 0 ? transversions / n : 0;
    const one = 1 - 2 * p - q;
    const two = 1 - 2 * q;
    const saturated = one <= 0 || two <= 0;
    return {
        transitions,
        transversions,
        saturated,
        distance: saturated ? 0 : -0.5 * Math.log(one) - 0.25 * Math.log(two),
    };
}

function lastMeta(frames: VisualFrame[], key: string): unknown {
    return frames.at(-1)?.meta[key];
}

describe("Kimura 2-parameter distance", () => {
    it("matches the independent class counts and closed form", () => {
        const expected = oracle(input.sequenceA, input.sequenceB);
        const frames = collect();
        expect(lastMeta(frames, "transitions")).toBe(expected.transitions);
        expect(lastMeta(frames, "transversions")).toBe(expected.transversions);
        expect(lastMeta(frames, "saturated")).toBe(expected.saturated);
        expect(lastMeta(frames, "distance") as number).toBeCloseTo(expected.distance, 8);
    });

    it("returns zero for identical sequences", () => {
        const frames = collect({ sequenceA: "ACGTACGT", sequenceB: "ACGTACGT" });
        expect(lastMeta(frames, "distance")).toBe(0);
        expect(lastMeta(frames, "saturated")).toBe(false);
    });

    it("reduces to the one-parameter correction when there are no transversions", () => {
        // Every difference is A<->G, a transition, so q = 0.
        const frames = collect({ sequenceA: "AAAA", sequenceB: "AGAA" });
        expect(lastMeta(frames, "transversions")).toBe(0);
        const p = 1 / 4;
        expect(lastMeta(frames, "distance") as number).toBeCloseTo(-0.5 * Math.log(1 - 2 * p), 8);
    });

    it("flags saturation for maximally divergent sequences", () => {
        const frames = collect({ sequenceA: "AAAAAAAA", sequenceB: "CCCCCCCC" });
        expect(lastMeta(frames, "saturated")).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        const n = input.sequenceA.length;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(3 * n);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
