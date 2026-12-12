/** Brute-force digit string, frame shape, determinism, and termination for the Champernowne constant. */
import { describe, expect, it } from "vitest";
import mod from "./champernowne-constant";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent construction: literally concatenate the integers. */
function bruteForceDigits(limit: number): string {
    let text = "";
    let value = 1;
    while (text.length < limit) {
        text += String(value);
        value += 1;
    }
    return text;
}

describe("Champernowne Constant Digit", () => {
    const digits = bruteForceDigits(1000);

    it("matches the concatenated integers for positions 1..1000", () => {
        for (let position = 1; position <= 1000; position += 1) {
            const frames = [...mod.run({ position })];
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["digit"]).toBe(digits[position - 1]);
        }
    });

    it("handles block boundaries", () => {
        for (const position of [1, 9, 10, 189, 190, 289, 290, 999, 1000]) {
            const frames = [...mod.run({ position })];
            expect(frames[frames.length - 1]?.meta["digit"]).toBe(digits[position - 1]);
        }
    });

    it("clamps positions below one", () => {
        const frames = [...mod.run({ position: 0 })];
        expect(frames[frames.length - 1]?.meta["position"]).toBe(1);
        expect(frames[frames.length - 1]?.meta["digit"]).toBe("1");
    });

    it("handles a very large position without building the string", () => {
        const frames = [...mod.run({ position: 1e12 })];
        const final = frames[frames.length - 1]?.meta;
        expect(String(final?.["digit"])).toMatch(/^[0-9]$/);
        expect(frames.length).toBeLessThan(60);
    });

    it("has a well-formed frame stream on the default input", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic", () => {
        const first = [...mod.run({ position: 12345 })];
        const second = [...mod.run({ position: 12345 })];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
