/**
 * yellowstone-permutation.test.ts – Independent brute-force sequence, frame
 * shape, coverage, determinism, and termination for the Yellowstone rule.
 */
import { describe, expect, it } from "vitest";
import mod from "./yellowstone-permutation";
import type { VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    while (b !== 0) [a, b] = [b, a % b];
    return a;
}

/** Independent oracle: scan unused numbers from 4 upward for the first fit. */
function reference(count: number): number[] {
    const sequence = [1, 2, 3];
    const used = new Set(sequence);
    while (sequence.length < count) {
        const previous = sequence[sequence.length - 1]!;
        const before = sequence[sequence.length - 2]!;
        let candidate = 4;
        while (
            used.has(candidate) ||
            gcd(candidate, previous) !== 1 ||
            gcd(candidate, before) <= 1
        ) {
            candidate += 1;
        }
        sequence.push(candidate);
        used.add(candidate);
    }
    return sequence;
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

describe("Yellowstone Permutation", () => {
    for (const terms of [4, 12, 25, 40]) {
        it(`matches the brute-force sequence for ${terms} terms`, () => {
            const meta = finalMeta(frames({ terms }));
            expect(meta["sequence"]).toEqual(reference(terms));
        });
    }

    it("keeps every term distinct and respects both gcd rules", () => {
        const sequence = finalMeta(frames({ terms: 30 }))["sequence"] as number[];
        expect(new Set(sequence).size).toBe(sequence.length);
        for (let i = 3; i < sequence.length; i += 1) {
            expect(gcd(sequence[i]!, sequence[i - 1]!)).toBe(1);
            expect(gcd(sequence[i]!, sequence[i - 2]!)).toBeGreaterThan(1);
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
