/**
 * mayan-numerals.test.ts
 * The digit list is checked against an independent base-20 conversion, and
 * the place-value expansion is checked to recover the input. Frame shape,
 * determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mayan-numerals";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(n: number): number[] {
    if (n === 0) return [0];
    const digits: number[] = [];
    let value = n;
    while (value > 0) {
        digits.unshift(value % 20);
        value = Math.floor(value / 20);
    }
    return digits;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Mayan Numerals", () => {
    for (const n of [0, 1, 19, 20, 399, 400, 2026, 999_999]) {
        it(`converts ${n} to the reference base-20 digits`, () => {
            const list = frames({ n });
            const final = list[list.length - 1]?.meta;
            const expected = reference(n);
            expect(final?.["digits"]).toEqual(expected);
            const placeValues = final?.["placeValues"] as number[];
            const rebuilt = expected.reduce((sum, digit, index) => sum + digit * (placeValues[index] as number), 0);
            expect(rebuilt).toBe(n);
            expect(final?.["value"]).toBe(n);
        });
    }

    it("describes digits with dots, bars, and a shell for zero", () => {
        const list = frames({ n: 19 });
        const final = list[list.length - 1]?.meta;
        expect(final?.["glyphs"]).toEqual(["3 bars + 4 dots"]);
        const zero = frames({ n: 0 });
        expect(zero[zero.length - 1]?.meta["glyphs"]).toEqual(["shell"]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { n: "x" }, { n: -5 }, { n: 1e12 }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
