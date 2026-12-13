/**
 * lychrel-number.test.ts – Independent BigInt orbit, frame shape, coverage,
 * determinism, and termination for the Lychrel process.
 */
import { describe, expect, it } from "vitest";
import mod from "./lychrel-number";
import type { VisualFrame } from "@/types";

function reverse(value: string): string {
    return value.split("").reverse().join("").replace(/^0+/, "") || "0";
}

/** Independent oracle: plain BigInt reverse-and-add with the same budget. */
function reference(start: string, maxSteps: number): { sequence: string[]; palindrome: boolean } {
    const sequence = [start];
    let current = BigInt(start);
    let palindrome = current.toString() === reverse(current.toString());
    let steps = 0;
    while (!palindrome && steps < maxSteps) {
        current = current + BigInt(reverse(current.toString()));
        sequence.push(current.toString());
        palindrome = current.toString() === reverse(current.toString());
        steps += 1;
    }
    return { sequence, palindrome };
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

describe("Lychrel Number Process", () => {
    for (const [start, maxSteps] of [
        ["195", 24],
        ["196", 24],
        ["89", 24],
        ["999999999999999999", 20],
    ] as const) {
        it(`follows the reference orbit from ${start}`, () => {
            const meta = finalMeta(frames({ start, maxSteps }));
            const expected = reference(start, maxSteps);
            expect(meta["sequence"]).toEqual(expected.sequence);
            expect(meta["palindrome"]).toBe(expected.palindrome);
            expect(meta["steps"]).toBe(expected.sequence.length - 1);
        });
    }

    it("detects an immediate palindrome without iterating", () => {
        const meta = finalMeta(frames({ start: 121 }));
        expect(meta["palindrome"]).toBe(true);
        expect(meta["steps"]).toBe(0);
        expect(meta["sequence"]).toEqual(["121"]);
    });

    it("reaches 9339 from 195", () => {
        const meta = finalMeta(frames({ start: 195, maxSteps: 24 }));
        expect(meta["sequence"]).toEqual(["195", "786", "1473", "5214", "9339"]);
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
