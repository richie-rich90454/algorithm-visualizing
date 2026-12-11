/**
 * chaocipher.test.ts - Independent decryption oracle, alphabet invariants,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./chaocipher";
import type { VisualFrame } from "@/types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function keyedAlphabet(key: string): string {
    const seen = new Set<string>();
    let result = "";
    for (const char of key.toUpperCase().replace(/[^A-Z]/g, "")) {
        if (!seen.has(char)) {
            seen.add(char);
            result += char;
        }
    }
    for (const char of ALPHABET) {
        if (!seen.has(char)) result += char;
    }
    return result;
}

function permute(alphabet: string, removeAt: number, insertAt: number, rotateTo: string): string {
    const chars = alphabet.split("");
    const moved = chars.splice(removeAt, 1)[0] ?? "A";
    chars.splice(insertAt, 0, moved);
    const pivot = Math.max(0, chars.indexOf(rotateTo));
    return chars.slice(pivot).join("") + chars.slice(0, pivot).join("");
}

/** Independent decoder written directly from the documented rotation rules. */
function decrypt(ciphertext: string, key: string): string {
    let left = ALPHABET;
    let right = keyedAlphabet(key);
    let plaintext = "";
    for (const cipher of ciphertext) {
        const index = Math.max(0, right.indexOf(cipher));
        const plain = left[index] ?? "A";
        plaintext += plain;
        left = permute(left, 1, 13, cipher);
        right = permute(right, 2, 13, plain);
    }
    return plaintext;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(52);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(26);
        const left = String(frame.meta["left"]);
        const right = String(frame.meta["right"]);
        expect(left.split("").sort().join("")).toBe(ALPHABET);
        expect(right.split("").sort().join("")).toBe(ALPHABET);
    });
}

describe("Chaocipher", () => {
    it("round-trips through an independent decoder for several messages", () => {
        const cases: Array<{ plaintext: string; key: string }> = [
            { plaintext: "ATTACKATDAWN", key: "CIPHER" },
            { plaintext: "THEQUICKBROWNFOX", key: "ZEBRAS" },
            { plaintext: "A", key: "KEY" },
            { plaintext: "HELLO WORLD", key: "ALPHABET" },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            const plaintext = String(final["plaintext"]);
            const ciphertext = String(final["ciphertext"]);
            expect(ciphertext.length).toBe(plaintext.length);
            expect(decrypt(ciphertext, testCase.key)).toBe(plaintext);
        }
    });

    it("keeps both alphabets as permutations on every frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const rows = frame.entities.filter((entity) => entity.metadata["row"] === 0);
            expect(rows).toHaveLength(26);
            expect(new Set(rows.map((entity) => entity.label)).size).toBe(26);
        }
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
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
