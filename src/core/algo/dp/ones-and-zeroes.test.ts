/**
 * ones-and-zeroes.test.ts - Brute-force subset enumeration, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ones-and-zeroes";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every subset and keep the largest one that fits both budgets. */
function oracle(strs: string[], zeros: number, ones: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << strs.length; mask += 1) {
        let z = 0;
        let o = 0;
        let size = 0;
        for (let i = 0; i < strs.length; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            size += 1;
            for (const ch of strs[i] ?? "") {
                if (ch === "0") z += 1;
                else if (ch === "1") o += 1;
            }
        }
        if (z <= zeros && o <= ones) best = Math.max(best, size);
    }
    return best;
}

describe("Ones and Zeroes", () => {
    it("matches brute-force subset enumeration", () => {
        const cases = [
            { strs: ["10", "0001", "111001", "1", "0"], zeros: 5, ones: 3 },
            { strs: ["10", "0", "1"], zeros: 1, ones: 1 },
            { strs: ["111", "000"], zeros: 3, ones: 0 },
            { strs: ["1"], zeros: 0, ones: 0 },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(c.strs, c.zeros, c.ones));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
