/** pollux-cipher.test.ts - Independent Morse reference, digit property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./pollux-cipher";
import type { VisualFrame } from "@/types";

/** A small independent Morse table written out by hand. */
const MORSE: Record<string, string> = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
    I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
    Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
    Y: "-.--", Z: "--..",
};

function reference(text: string, key: string): string {
    const [dot, dash, sep] = key.split("");
    let out = "";
    for (const ch of text.toUpperCase()) {
        if (ch === " ") {
            out += sep + sep;
            continue;
        }
        const morse = MORSE[ch];
        if (!morse) continue;
        for (const symbol of morse) out += symbol === "." ? dot : dash;
        out += sep;
    }
    return out;
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((e) => e.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("pollux-cipher", () => {
    it("matches an independent Morse-to-digit reference", () => {
        const cases: Array<{ text: string; key: string }> = [
            { text: "POLLUX", key: "375" },
            { text: "SOS", key: "241" },
            { text: "ATTACK AT DAWN", key: "908" },
            { text: "HELLO WORLD", key: "123" },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, [...input.text.toUpperCase()].length);
            const ciphertext = String(frames[frames.length - 1]?.meta["ciphertext"]);
            expect(ciphertext).toBe(reference(input.text, input.key));
        }
    });

    it("emits only the three key digits", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const ciphertext = String(frames[frames.length - 1]?.meta["ciphertext"]);
        expect(ciphertext).toMatch(/^[375]+$/);
        expect(ciphertext.length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["ciphertext"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["ciphertext"]);
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
