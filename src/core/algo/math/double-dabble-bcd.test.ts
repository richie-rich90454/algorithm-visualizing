/** Brute-force decimal conversion, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./double-dabble-bcd";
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

describe("Double Dabble (Binary to BCD)", () => {
    it("converts every value from 0 to 999", () => {
        for (let n = 0; n <= 999; n += 1) {
            const list = frames({ n });
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["bcd"]).toBe(String(n));
            expect(meta?.["decimal"]).toBe(n);
        }
    });

    it("keeps every nibble a decimal digit after each shift", () => {
        const list = frames({ n: 173 });
        checkShape(list, true);
        for (const frame of list) {
            if (frame.codeLineNumber === 2) continue; // the add-3 frame may hold 10..12 before the shift
            const digits = frame.meta["digits"] as number[];
            for (const digit of digits) {
                expect(digit).toBeGreaterThanOrEqual(0);
                expect(digit).toBeLessThanOrEqual(9);
            }
        }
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
