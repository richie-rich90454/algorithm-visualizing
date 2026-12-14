/**
 * number-of-ways-to-separate-numbers.test.ts - Brute-force split enumeration,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./number-of-ways-to-separate-numbers";

const MOD = 1_000_000_007;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every split point mask and keep the non-decreasing, zero-safe ones. */
function oracle(s: string): number {
    const n = s.length;
    let count = 0;
    for (let mask = 0; mask < 1 << (n - 1); mask += 1) {
        let ok = true;
        let previous = -1;
        let start = 0;
        for (let end = 1; end <= n; end += 1) {
            if (end < n && ((mask >> (end - 1)) & 1) === 0) continue;
            const part = s.slice(start, end);
            if (part.length > 1 && part[0] === "0") {
                ok = false;
                break;
            }
            const value = Number(part);
            if (value < previous) {
                ok = false;
                break;
            }
            previous = value;
            start = end;
        }
        if (ok) count += 1;
    }
    return count;
}

describe("Ways to Separate Numbers", () => {
    it("matches brute-force split enumeration", () => {
        for (const s of ["1234", "1000", "0", "10", "112233", "9876", "101", "1203"]) {
            const frames = collect({ s });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(s) % MOD);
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
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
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
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
