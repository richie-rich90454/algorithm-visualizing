import { describe, expect, it } from "vitest";
import mod from "./quater-imaginary-conversion";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

/** Evaluate a base-2i digit string (most significant first) as (re, im). */
function evaluate(representation: string): { re: number; im: number } {
    let re = 0;
    let im = 0;
    let powerRe = 1;
    let powerIm = 0;
    const digits = representation.split("").reverse();
    for (const char of digits) {
        const digit = Number(char);
        re += digit * powerRe;
        im += digit * powerIm;
        const nextRe = -2 * powerIm;
        const nextIm = 2 * powerRe;
        powerRe = nextRe;
        powerIm = nextIm;
    }
    return { re, im };
}

describe("Quater-Imaginary Base Conversion", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("evaluates back to the original integer with digits 0..3", () => {
        for (let n = -100; n <= 100; n += 1) {
            const list = frames({ n });
            const final = list[list.length - 1];
            const representation = String(final?.meta.final);
            expect(representation).toMatch(/^[0-3]+$/);
            const value = evaluate(representation);
            expect(value.re).toBe(n);
            expect(value.im).toBe(0);
        }
    });
});
