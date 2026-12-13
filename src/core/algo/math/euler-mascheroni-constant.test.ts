/**
 * euler-mascheroni-constant.test.ts – Known-constant and harmonic-sum oracles,
 * frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./euler-mascheroni-constant";

function collect(input: unknown) {
    return [...mod.run(input)];
}

const GAMMA = 0.5772156649015329;

describe("Euler-Mascheroni Constant", () => {
    it("matches the known constant and an independent harmonic sum", () => {
        const n = 20;
        const frames = collect({ n });
        const last = frames[frames.length - 1];
        expect(Math.abs((last?.meta["estimate"] as number) - GAMMA)).toBeLessThan(1e-6);

        let harmonic = 0;
        for (let k = n; k >= 1; k -= 1) {
            harmonic += 1 / k;
        }
        expect(last?.meta["harmonic"]).toBeCloseTo(harmonic, 12);
        expect(last?.meta["rawDifference"]).toBeCloseTo(harmonic - Math.log(n), 12);
        expect(last?.meta["rawDifference"] as number).toBeGreaterThan(last?.meta["estimate"] as number);
    });

    it("improves on the raw difference for every iteration", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            const k = frame.meta["k"] as number;
            if (k > 0) {
                const raw = frame.meta["rawDifference"] as number;
                const estimate = frame.meta["estimate"] as number;
                expect(Math.abs(estimate - GAMMA)).toBeLessThan(Math.abs(raw - GAMMA));
            }
        }
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBe(4);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
