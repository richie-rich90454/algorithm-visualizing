/**
 * braille-encoding.test.ts
 * Round-trips through an independent Braille decoder written here, plus known
 * cells, frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./braille-encoding";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function encoded(text: string): string {
    const all = frames({ text });
    return all[all.length - 1]!.meta["output"] as string;
}

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
const PATTERNS = [
    "1", "12", "14", "145", "15", "124", "1245", "125", "24", "245",
    "13", "123", "134", "1345", "135", "1234", "12345", "1235", "234", "2345",
    "136", "1236", "2456", "1346", "13456", "1356",
];
const PUNCTUATION: Array<[string, string]> = [
    [",", "2"], [".", "256"], ["?", "236"], ["!", "235"], [";", "23"], [":", "25"], ["'", "3"], ["-", "36"],
];
const DOT_BIT: Record<string, number> = { "1": 1, "2": 2, "3": 4, "4": 8, "5": 16, "6": 32 };

function maskOf(pattern: string): number {
    let bits = 0;
    for (const dot of pattern) bits |= DOT_BIT[dot] ?? 0;
    return bits;
}

/** Independent decoder built from the standard dot patterns. */
function decode(cells: string): string {
    const letterByMask = new Map<number, string>(
        ALPHABET.split("").map((letter, index) => [maskOf(PATTERNS[index] as string), letter]),
    );
    const punctByMask = new Map<number, string>(
        PUNCTUATION.map(([symbol, pattern]) => [maskOf(pattern), symbol]),
    );
    let out = "";
    let capital = false;
    let number = false;
    for (const ch of cells) {
        if (ch === " ") {
            out += " ";
            capital = false;
            number = false;
            continue;
        }
        const value = ch.codePointAt(0);
        if (value === undefined || value < 0x2800 || value > 0x283f) {
            out += ch;
            continue;
        }
        const bits = value - 0x2800;
        if (bits === 0x20) {
            capital = true;
            continue;
        }
        if (bits === 0x3c) {
            number = true;
            continue;
        }
        const letter = letterByMask.get(bits);
        if (letter !== undefined) {
            if (number && "abcdefghij".includes(letter)) {
                out += "1234567890"["abcdefghij".indexOf(letter)];
            } else {
                number = false;
                out += capital ? letter.toUpperCase() : letter;
                capital = false;
            }
            continue;
        }
        const punct = punctByMask.get(bits);
        if (punct !== undefined) {
            out += punct;
            capital = false;
            number = false;
            continue;
        }
        out += "?";
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Braille Encoding", () => {
    it("produces the documented cells", () => {
        expect(encoded("abc")).toBe("⠁⠃⠉");
        expect(encoded("A")).toBe("⠠⠁");
        expect(encoded("1")).toBe("⠼⠁");
        expect(encoded("10")).toBe("⠼⠁⠚");
        expect(encoded("a,b")).toBe("⠁⠂⠃");
        expect(encoded(" ")).toBe(" ");
    });

    it("round-trips seeded random supported text", () => {
        let seed = 4242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = "abcXYZ019 ,.!?;:'-";
        let checked = 0;
        while (checked < 120) {
            const length = rand() % 14;
            let text = "";
            for (let i = 0; i < length; i += 1) text += alphabet[rand() % alphabet.length];
            if (/[0-9][A-Za-z]/.test(text) || /[A-Za-z][0-9]/.test(text)) continue;
            expect(decode(encoded(text)), JSON.stringify(text)).toBe(text);
            checked += 1;
        }
    });

    it("emits only Braille cells, indicator signs, and spaces", () => {
        for (const text of ["Hello, World 2026!", "abc", "  ", "A1!"]) {
            for (const cell of encoded(text)) {
                const value = cell.codePointAt(0) ?? 0;
                expect(cell === " " || (value >= 0x2800 && value <= 0x283f)).toBe(true);
            }
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(120);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
