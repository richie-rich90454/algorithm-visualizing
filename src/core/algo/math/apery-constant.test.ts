/** Correctness against a direct zeta(3) partial sum, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./apery-constant";
import type { VisualFrame } from "@/types";

const ZETA3 = 1.2020569031595942;

/** Direct tail of the ordinary series, accurate to about 1e-11 at 200000 terms. */
function directZeta3(terms: number): number {
    let sum = 0;
    for (let n = 1; n <= terms; n += 1) sum += 1 / (n * n * n);
    return sum;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Apéry's Constant", () => {
    const oracle = directZeta3(200000);

    for (const terms of [5, 10, 20]) {
        it(`approaches zeta(3) with ${terms} terms`, () => {
            const frames = [...mod.run({ terms })];
            checkFrames(frames);
            const sum = Number(frames[frames.length - 1]?.meta["sum"]);
            const tolerance = terms >= 20 ? 1e-9 : terms >= 10 ? 1e-6 : 1e-3;
            expect(Math.abs(sum - oracle)).toBeLessThan(tolerance);
        });
    }

    it("default input is close to the known constant", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const sum = Number(frames[frames.length - 1]?.meta["sum"]);
        expect(Math.abs(sum - ZETA3)).toBeLessThan(1e-9);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
