/** Brute-force product oracle and value-preservation property. */
import { describe, expect, it } from "vitest";
import mod from "./wallace-tree-multiplication";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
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

describe("Wallace Tree Multiplication", () => {
    for (const [a, b] of [
        [7, 7],
        [0, 5],
        [5, 0],
        [3, 4],
        [6, 5],
        [15, 13],
        [1, 1],
        [12, 10],
    ]) {
        it(`multiplies ${a} by ${b} and preserves the running total`, () => {
            const list = frames({ a, b });
            checkShape(list, a === 7 && b === 7);
            for (const frame of list) expect(frame.meta["total"]).toBe(a * b);
            expect(list[list.length - 1]?.meta["product"]).toBe(a * b);
        });
    }

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
