/** POSTNET bars against an independent 2-of-5 table and check-digit oracle. */
import { describe, expect, it } from "vitest";
import mod from "./postnet-barcode";
import type { VisualFrame } from "@/types";

const PATTERNS: Record<string, string> = {
    "0": "11000",
    "1": "00011",
    "2": "00101",
    "3": "00110",
    "4": "01001",
    "5": "01010",
    "6": "01100",
    "7": "10001",
    "8": "10010",
    "9": "10100",
};

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function bars(input: unknown = mod.defaultInput): string {
    return String((frames(input).at(-1) as VisualFrame).meta["bars"] ?? "");
}

function expected(zip: string): string {
    const digits = [...zip];
    const sum = digits.reduce((total, digit) => total + Number(digit), 0);
    const check = (10 - (sum % 10)) % 10;
    const symbol = (pattern: string): string => [...pattern].map((bit) => (bit === "1" ? "|" : ".")).join("");
    return `|${digits.map((digit) => symbol(PATTERNS[digit] ?? "")).join("")}${symbol(PATTERNS[String(check)] ?? "")}|`;
}

describe("POSTNET Barcode", () => {
    it("matches the independent encoder on the default zip", () => {
        expect(bars()).toBe(expected("12345"));
    });

    it("round-trips several zip codes", () => {
        for (const zip of ["12345", "00000", "98765", "1", "90210"]) {
            expect(bars({ zip })).toBe(expected(zip));
        }
    });

    it("uses exactly two tall bars per digit", () => {
        const payload = bars({ zip: "90210" }).slice(1, -1);
        for (let index = 0; index < payload.length; index += 5) {
            const block = payload.slice(index, index + 5);
            expect([...block].filter((bar) => bar === "|").length).toBe(2);
        }
    });

    it("falls back to a valid default for junk input", () => {
        expect(bars({ zip: "abc" })).toBe(expected("12345"));
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
