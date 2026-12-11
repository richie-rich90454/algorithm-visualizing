/**
 * fractionated-morse-cipher.test.ts - Independent decoder oracle, bijection of
 * the triple table, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fractionated-morse-cipher";
import type { VisualFrame } from "@/types";

const MORSE: Record<string, string> = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
    H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
    O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
    V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
};
const REVERSE_MORSE = new Map(Object.entries(MORSE).map(([letter, code]) => [code, letter]));

function keyedAlphabet(key: string): string {
    const seen = new Set<string>();
    let result = "";
    for (const char of key.toUpperCase().replace(/[^A-Z]/g, "")) {
        if (!seen.has(char)) {
            seen.add(char);
            result += char;
        }
    }
    for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        if (!seen.has(char)) result += char;
    }
    return result;
}

function triples(): string[] {
    const symbols = ".-x";
    const result: string[] = [];
    for (let index = 0; index < 27; index += 1) {
        if (index === 26) continue;
        const digits = [Math.floor(index / 9) % 3, Math.floor(index / 3) % 3, index % 3];
        result.push(digits.map((digit) => symbols[digit] ?? "x").join(""));
    }
    return result;
}

/** Independent decoder: table lookup, strip padding, split on x. */
function decode(ciphertext: string, key: string): string {
    const alphabet = keyedAlphabet(key);
    const reverse = new Map<string, string>();
    triples().forEach((triple, index) => reverse.set(alphabet[index] ?? "A", triple));
    const stream = ciphertext
        .split("")
        .map((letter) => reverse.get(letter) ?? "")
        .join("")
        .replace(/x+$/, "");
    if (stream.length === 0) return "";
    return stream
        .split("x")
        .map((token) => (token === "" ? " " : REVERSE_MORSE.get(token) ?? "?"))
        .join("");
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(3);
        const cols = Number(frame.meta["cols"]);
        expect(cols).toBeGreaterThanOrEqual(1);
        expect(frame.entities.length).toBe(3 * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Fractionated Morse", () => {
    it("round-trips through an independent decoder", () => {
        const cases: Array<{ plaintext: string; key: string }> = [
            { plaintext: "HELLO WORLD", key: "ZEBRAS" },
            { plaintext: "THE QUICK BROWN FOX", key: "CIPHER" },
            { plaintext: "A", key: "KEY" },
            { plaintext: "SOS SOS", key: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            const ciphertext = String(final["ciphertext"]);
            const normalized = testCase.plaintext.toUpperCase().replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim();
            expect(decode(ciphertext, testCase.key)).toBe(normalized);
        }
    });

    it("maps the 26 non-padding triples bijectively", () => {
        const list = triples();
        expect(list).toHaveLength(26);
        expect(new Set(list).size).toBe(26);
        expect(list).not.toContain("xxx");
    });

    it("emits one cipher letter per non-padding triple", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const groups = final["groups"] as string[];
        const ciphertext = String(final["ciphertext"]);
        expect(ciphertext.length).toBe(groups.filter((group) => group !== "xxx").length);
        expect(String(final["morse"]).length % 3).toBe(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
    });
});
