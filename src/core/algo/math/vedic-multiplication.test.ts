import { describe, expect, it } from "vitest";
import mod from "./vedic-multiplication";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function product(list: VisualFrame[]): string {
    const last = list[list.length - 1];
    return String(last?.meta.result ?? "");
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Vedic Multiplication", () => {
    it("matches exact big-integer multiplication", () => {
        const cases: Array<[number, number]> = [
            [123, 45],
            [0, 7],
            [9, 9],
            [1000, 999],
            [7, 0],
            [12, 34],
            [9999, 9999],
        ];
        for (const [a, b] of cases) {
            expect(product(frames({ a, b }))).toBe(String(BigInt(a) * BigInt(b)));
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames());
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
