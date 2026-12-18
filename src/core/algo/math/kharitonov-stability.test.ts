/**
 * kharitonov-stability.test.ts
 * The four extreme polynomials and their stability verdicts are compared with
 * an independent construction and the exact cubic Hurwitz criterion. Frame
 * shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kharitonov-stability";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function referenceKharitonov(lower: number[], upper: number[]): number[][] {
    const result: number[][] = [[], [], [], []];
    lower.forEach((lo, index) => {
        const hi = upper[index] as number;
        const pattern = index % 4;
        const picks = [
            pattern === 0 || pattern === 1 ? lo : hi,
            pattern === 0 || pattern === 1 ? hi : lo,
            pattern === 0 || pattern === 3 ? hi : lo,
            pattern === 1 || pattern === 2 ? hi : lo,
        ];
        picks.forEach((value, which) => (result[which] as number[]).push(value));
    });
    return result;
}

function hurwitzCubic(coefficients: number[]): boolean {
    const [a0, a1, a2, a3] = coefficients as [number, number, number, number];
    return a0 > 0 && a1 > 0 && a2 > 0 && a3 > 0 && a1 * a2 > a0 * a3;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Kharitonov Stability", () => {
    for (const config of [
        { lower: [1, 2, 3, 1], upper: [1.5, 2.5, 3.5, 1.5] },
        { lower: [1, 1, 1, 1], upper: [2, 2, 2, 2] },
        { lower: [0.5, 1, 2, 3], upper: [1, 2, 3, 4] },
        { lower: [1, 2, 3, 1], upper: [1.5, 2.5, 3.5, 10] },
    ]) {
        it(`matches the cubic criterion for ${JSON.stringify(config)}`, () => {
            const list = frames(config);
            const final = list[list.length - 1]?.meta;
            const expected = referenceKharitonov(config.lower, config.upper).map(hurwitzCubic);
            expect(final?.["results"]).toEqual(expected);
            expect(final?.["stable"]).toBe(expected.every(Boolean));
        });
    }

    it("accepts the stable default family and rejects a wide unstable one", () => {
        const stable = frames(mod.defaultInput);
        expect(stable[stable.length - 1]?.meta["stable"]).toBe(true);
        const unstable = frames({ lower: [1, 2, 3, 1], upper: [1.5, 2.5, 3.5, 10] });
        expect(unstable[unstable.length - 1]?.meta["stable"]).toBe(false);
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
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [
            null,
            undefined,
            {},
            { lower: "x" },
            { lower: [1], upper: [2] },
            { lower: [5, 5], upper: [1, 1] },
        ]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
