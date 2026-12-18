/**
 * isbn-checksum.test.ts - Independent check-digit oracle, known valid and
 * invalid codes, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { expectedCheckDigit, isValidIsbn, normalizeIsbn } from "./isbn-checksum";

/** Independent validator written directly from the ISBN definitions. */
function oracle(raw: string): boolean {
    const s = raw.replace(/[-\s]/g, "").toUpperCase();
    let sum = 0;
    if (s.length === 10) {
        for (let i = 0; i < 10; i += 1) {
            const c = s[i]!;
            const v = c === "X" ? 10 : "0123456789".includes(c) ? Number(c) : NaN;
            if (Number.isNaN(v)) return false;
            sum += (10 - i) * v;
        }
        return sum % 11 === 0;
    }
    if (s.length === 13) {
        for (let i = 0; i < 13; i += 1) {
            const c = s[i]!;
            if (!"0123456789".includes(c)) return false;
            sum += Number(c) * (i % 2 === 0 ? 1 : 3);
        }
        return sum % 10 === 0;
    }
    return false;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("ISBN check digit", () => {
    const cases = [
        "0-306-40615-2",
        "0306406152",
        "0-8044-2957-X",
        "978-0-306-40615-7",
        "9780306406157",
        "978-3-16-148410-0",
        "0-306-40615-3",
        "978-0-306-40615-8",
        "12345",
        "030640615",
        "978030640615X",
    ];
    it("agrees with the independent oracle on validity", () => {
        for (const isbn of cases) {
            expect(isValidIsbn(isbn)).toBe(oracle(isbn));
        }
        expect(isValidIsbn("0-306-40615-2")).toBe(true);
        expect(isValidIsbn("978-0-306-40615-7")).toBe(true);
        expect(isValidIsbn("0-306-40615-3")).toBe(false);
    });

    it("derives the check character from the leading characters", () => {
        expect(expectedCheckDigit("0306406152")).toBe("2");
        expect(expectedCheckDigit("080442957X")).toBe("X");
        expect(expectedCheckDigit("9780306406157")).toBe("7");
        expect(normalizeIsbn(" 978-0 306-40615-7 ")).toBe("9780306406157");
    });

    it("reports the verdict in the final frame", () => {
        for (const isbn of cases) {
            const last = collect({ isbn }).at(-1)!;
            expect(last.meta["valid"]).toBe(oracle(isbn));
            expect(last.meta["isbn"]).toBe(normalizeIsbn(isbn).slice(0, 13));
        }
    });

    it("does not truncate longer input into a valid code", () => {
        expect(isValidIsbn("9780306406157X")).toBe(false);
        const last = collect({ isbn: "9780306406157X" }).at(-1)!;
        expect(last.meta["isbn"]).toBe("9780306406157X");
        expect(last.meta["valid"]).toBe(false);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
