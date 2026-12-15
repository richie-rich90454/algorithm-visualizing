/** Independent decode and brute-force oracle, frame shape, determinism, and termination for bijective numeration. */
import { describe, expect, it } from "vitest";
import mod from "./bijective-numeration";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function decode(digits: number[], base: number): number {
    let value = 0;
    for (let index = digits.length - 1; index >= 0; index -= 1) value = value * base + (digits[index] as number);
    return value;
}

function bruteForce(base: number, maxLength: number): Map<number, number[]> {
    const map = new Map<number, number[]>();
    const build = (prefix: number[]): void => {
        if (prefix.length > 0) map.set(decode(prefix, base), prefix.slice());
        if (prefix.length === maxLength) return;
        for (let digit = 1; digit <= base; digit += 1) {
            prefix.push(digit);
            build(prefix);
            prefix.pop();
        }
    };
    build([]);
    return map;
}

describe("Bijective Numeration", () => {
    const cases = [
        { n: 2026, base: 26 },
        { n: 1, base: 2 },
        { n: 26, base: 26 },
        { n: 27, base: 26 },
        { n: 100, base: 10 },
        { n: 999, base: 36 },
    ];

    for (const { n, base } of cases) {
        it(`round-trips ${n} in base ${base}`, () => {
            const frames = [...mod.run({ n, base })];
            checkFrames(frames, n === 2026 && base === 26);
            const final = frames[frames.length - 1]?.meta;
            const digits = final?.["digits"] as number[];
            expect(digits.every((digit) => digit >= 1 && digit <= base)).toBe(true);
            expect(decode(digits, base)).toBe(n);
            expect(final?.["decoded"]).toBe(n);
            expect(final?.["matches"]).toBe(true);
        });
    }

    it("agrees with brute-force enumeration for small values", () => {
        const oracle = bruteForce(3, 5);
        for (let n = 1; n <= 40; n += 1) {
            const frames = [...mod.run({ n, base: 3 })];
            const digits = frames[frames.length - 1]?.meta["digits"] as number[];
            expect(digits).toEqual(oracle.get(n));
        }
    });

    it("uses no zero digit", () => {
        const frames = [...mod.run({ n: 5000, base: 7 })];
        const digits = frames[frames.length - 1]?.meta["digits"] as number[];
        expect(digits).not.toContain(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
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
