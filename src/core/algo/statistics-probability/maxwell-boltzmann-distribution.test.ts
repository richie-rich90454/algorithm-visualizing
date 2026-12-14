/** maxwell-boltzmann-distribution.test.ts - Independent density and summary checks. */

import { describe, expect, it } from "vitest";
import mod from "./maxwell-boltzmann-distribution";
import type { VisualFrame } from "@/types";

interface Input {
    temperature: number;
    mass: number;
    bins: number;
}

/** Independent Maxwell-Boltzmann density and its normalization. */
function reference(input: Input): number[] {
    const a = Math.sqrt(input.temperature / input.mass);
    const dv = (4 * a) / input.bins;
    const raw = Array.from({ length: input.bins }, (_, k) => {
        const v = (k + 0.5) * dv;
        return (Math.sqrt(2 / Math.PI) * v * v * Math.exp(-(v * v) / (2 * a * a))) / (a * a * a);
    });
    const total = raw.reduce((s, v) => s + v, 0);
    return raw.map((v) => v / total);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Maxwell-Boltzmann Distribution", () => {
    it("matches an independent density and normalization", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const pmf = final["pmf"] as number[];
        const expected = reference(input);
        for (let k = 0; k < expected.length; k += 1) expect(pmf[k]).toBeCloseTo(expected[k]!, 12);
        expect(pmf.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    });

    it("orders mode below mean below rms", () => {
        const final = [...mod.run(mod.defaultInput)].at(-1)!.meta;
        const a = Number(final["a"]);
        expect(final["mode"]).toBeCloseTo(a * Math.sqrt(2), 12);
        expect(final["mean"]).toBeCloseTo(2 * a * Math.sqrt(2 / Math.PI), 12);
        expect(final["rms"]).toBeCloseTo(a * Math.sqrt(3), 12);
        expect(Number(final["mode"])).toBeLessThan(Number(final["mean"]));
        expect(Number(final["mean"])).toBeLessThan(Number(final["rms"]));
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(seen.has(i)).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        const b = [...mod.run(mod.defaultInput)].map((f) => [f.description, f.meta]);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
