/**
 * nonogram-line-solver.test.ts - Brute-force row enumeration cross-check,
 * frame shape, full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./nonogram-line-solver";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function runsOf(bits: number[]): number[] {
    const out: number[] = [];
    let len = 0;
    for (const bit of bits) {
        if (bit === 1) {
            len += 1;
        } else if (len > 0) {
            out.push(len);
            len = 0;
        }
    }
    if (len > 0) {
        out.push(len);
    }
    return out;
}

/** Independent oracle: enumerate every binary row and test its run lengths. */
function brute(clues: number[], length: number): number {
    let count = 0;
    const total = 1 << length;
    for (let mask = 0; mask < total; mask += 1) {
        const bits: number[] = [];
        for (let i = 0; i < length; i += 1) {
            bits.push((mask >> (length - 1 - i)) & 1);
        }
        const runs = runsOf(bits);
        if (runs.length === clues.length && runs.every((value, index) => value === clues[index])) {
            count += 1;
        }
    }
    return count;
}

describe("NonogramLineSolver", () => {
    const cases: Array<{ clues: number[]; length: number }> = [
        { clues: [2, 1], length: 5 },
        { clues: [1], length: 1 },
        { clues: [3], length: 5 },
        { clues: [], length: 4 },
        { clues: [2, 2], length: 4 },
        { clues: [1, 1], length: 3 },
        { clues: [1, 1], length: 4 },
        { clues: [2], length: 4 },
        { clues: [4], length: 4 },
        { clues: [1, 2, 1], length: 7 },
    ];

    it("matches exhaustive row enumeration", () => {
        for (const item of cases) {
            const frames = collect(item);
            const last = frames[frames.length - 1];
            expect(Number(last?.meta["ways"])).toBe(brute(item.clues, item.length));
        }
    });

    it("reconstructs a legal row whenever the count is positive", () => {
        for (const item of cases) {
            const frames = collect(item);
            const last = frames[frames.length - 1];
            const ways = Number(last?.meta["ways"]);
            if (ways === 0) {
                continue;
            }
            const line = String(last?.meta["line"] ?? "");
            expect(line).toHaveLength(item.length);
            const bits = [...line].map((ch) => (ch === "#" ? 1 : 0));
            expect(runsOf(bits)).toEqual(item.clues);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("handles empty and impossible rows without throwing", () => {
        expect(() => collect({ clues: [], length: 0 })).not.toThrow();
        expect(() => collect({ clues: [5], length: 2 })).not.toThrow();
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
