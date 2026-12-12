/**
 * jury-stability-test.test.ts - Winding-number oracle, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./jury-stability-test";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

/**
 * Independent oracle: count the winding of P(e^{i theta}) around zero.
 * A polynomial of degree n with no roots on the circle is stable exactly
 * when the winding number equals n.
 */
function stableByWinding(coefficients: number[]): boolean {
    const degree = coefficients.length - 1;
    const steps = 20000;
    let previous = 0;
    let total = 0;
    for (let i = 0; i <= steps; i += 1) {
        const theta = (2 * Math.PI * i) / steps;
        let re = 0;
        let im = 0;
        coefficients.forEach((coefficient, k) => {
            re += coefficient * Math.cos(k * theta);
            im += coefficient * Math.sin(k * theta);
        });
        const argument = Math.atan2(im, re);
        if (i > 0) {
            let delta = argument - previous;
            while (delta > Math.PI) delta -= 2 * Math.PI;
            while (delta < -Math.PI) delta += 2 * Math.PI;
            total += delta;
        }
        previous = argument;
    }
    return Math.round(total / (2 * Math.PI)) === degree;
}

describe("JuryStabilityTest", () => {
    it("agrees with the winding-number oracle", () => {
        const samples = [
            [0.125, 0.25, 0.5, 1],
            [0.5, 0.5, 1],
            [1.25, 0.5, 1],
            [0.4, -1.5, 1],
            [0.1, -0.2, 0.3, 0.4, 1],
            [2, 0, 1],
        ];
        for (const coefficients of samples) {
            const frames = collect(mod.run({ coefficients }));
            const stable = frames.at(-1)?.meta["stable"];
            expect(stable, `coefficients ${coefficients.join(",")}`).toBe(stableByWinding(coefficients));
        }
    });

    it("flags a polynomial with a root outside the circle", () => {
        const frames = collect(mod.run({ coefficients: [1.25, 0.5, 1] }));
        expect(frames.at(-1)?.meta["stable"]).toBe(false);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        [...generator];
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
