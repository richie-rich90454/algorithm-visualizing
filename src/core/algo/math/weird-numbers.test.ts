/**
 * weird-numbers.test.ts – Independent divisor and subset enumeration, frame
 * shape, coverage, determinism, and termination for weird numbers.
 */
import { describe, expect, it } from "vitest";
import mod from "./weird-numbers";
import type { VisualFrame } from "@/types";

type Classification = {
    divisors: number[];
    sum: number;
    abundant: boolean;
    semiperfect: boolean;
    weird: boolean;
};

/** Independent oracle: trial divisors and exhaustive subset search. */
function reference(n: number): Classification {
    const divisors: number[] = [];
    for (let d = 1; d < n; d += 1) if (n % d === 0) divisors.push(d);
    const sum = divisors.reduce((total, value) => total + value, 0);
    const abundant = sum > n;
    let semiperfect = false;
    const search = (index: number, total: number): void => {
        if (semiperfect || total > n) return;
        if (total === n) {
            semiperfect = true;
            return;
        }
        if (index >= divisors.length) return;
        search(index + 1, total + divisors[index]!);
        search(index + 1, total);
    };
    if (abundant) search(0, 0);
    return { divisors, sum, abundant, semiperfect, weird: abundant && !semiperfect };
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(list: VisualFrame[]): Record<string, unknown> {
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Weird Numbers", () => {
    for (const n of [2, 12, 20, 70, 836, 945]) {
        it(`classifies ${n} like the exhaustive oracle`, () => {
            const meta = finalMeta(frames({ n }));
            const expected = reference(n);
            expect(meta["divisors"]).toEqual(expected.divisors);
            expect(meta["divisorSum"]).toBe(expected.sum);
            expect(meta["abundant"]).toBe(expected.abundant);
            expect(meta["weird"]).toBe(expected.weird);
            if (expected.abundant) expect(meta["semiperfect"]).toBe(expected.semiperfect);
        });
    }

    it("finds 70 as the smallest weird number", () => {
        for (let n = 2; n <= 70; n += 1) {
            const meta = finalMeta(frames({ n }));
            if (n < 70) expect(meta["weird"]).toBe(false);
            else expect(meta["weird"]).toBe(true);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
