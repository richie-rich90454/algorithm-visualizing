/**
 * student-attendance-record-ii.test.ts - Exhaustive enumeration oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./student-attendance-record-ii";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate all 3^n records and keep the valid ones. */
function brute(n: number): number {
    let count = 0;
    const total = 3 ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        let a = 0;
        let late = 0;
        let ok = true;
        for (let i = 0; i < n; i += 1) {
            const symbol = rest % 3;
            rest = Math.floor(rest / 3);
            if (symbol === 0) {
                late = 0;
            } else if (symbol === 1) {
                a += 1;
                late = 0;
            } else {
                late += 1;
            }
            if (a > 1 || late >= 3) {
                ok = false;
                break;
            }
        }
        if (ok) count += 1;
    }
    return count;
}

describe("Student Attendance Record II", () => {
    it("matches exhaustive enumeration for small lengths", () => {
        for (let n = 0; n <= 8; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(brute(n));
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
