/** Brute-force division oracle, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./non-restoring-division";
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

describe("Non-Restoring Division", () => {
    const cases: Array<[number, number]> = [
        [13, 3],
        [7, 3],
        [3, 5],
        [255, 15],
        [0, 7],
        [10, 2],
        [100, 7],
        [1, 1],
        [0, 1],
    ];

    for (const [dividend, divisor] of cases) {
        it(`computes ${dividend} / ${divisor} like the built-in operators`, () => {
            const list = frames({ dividend, divisor });
            checkShape(list, dividend === 13 && divisor === 3);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["quotient"]).toBe(Math.floor(dividend / divisor));
            expect(meta?.["remainder"]).toBe(dividend % divisor);
        });
    }

    it("reports division by zero without throwing", () => {
        const list = frames({ dividend: 9, divisor: 0 });
        checkShape(list, false);
        expect(list[list.length - 1]?.meta["valid"]).toBe(false);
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
