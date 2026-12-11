/** myszkowski-transposition.test.ts - Independent read-order reference, permutation property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./myszkowski-transposition";
import type { VisualFrame } from "@/types";

/** Straightforward reference: build the grid and read the groups in order. */
function reference(text: string, key: string): string {
    const cols = key.length;
    const rows = Math.ceil(text.length / cols);
    const padded = text.padEnd(rows * cols, "X");
    const letters = [...new Set([...key].sort())];
    let out = "";
    for (const letter of letters) {
        const columns = [...key].flatMap((ch, i) => (ch === letter ? [i] : []));
        if (columns.length === 1) {
            for (let r = 0; r < rows; r += 1) out += padded[r * cols + columns[0]!];
        } else {
            for (let r = 0; r < rows; r += 1) {
                for (const c of columns) out += padded[r * cols + c];
            }
        }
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

describe("myszkowski-transposition", () => {
    it("matches an independent group read on several keys", () => {
        const cases: Array<{ text: string; key: string }> = [
            { text: "CRYPTANALYSIS", key: "BANANA" },
            { text: "ATTACKATDAWN", key: "TOMATO" },
            { text: "HELLOWORLD", key: "KEY" },
            { text: "ABCDEFGH", key: "AAAA" },
            { text: "SECRET", key: "ZEBRA" },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const cols = input.key.length;
            const rows = Math.ceil(input.text.length / cols);
            checkFrames(frames, rows * cols);
            const final = frames[frames.length - 1]!;
            expect(final.meta["ciphertext"]).toBe(reference(input.text, input.key));
        }
    });

    it("produces a permutation of the padded plaintext", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const ciphertext = String(frames[frames.length - 1]?.meta["ciphertext"]);
        const cols = 6;
        const rows = Math.ceil("CRYPTANALYSIS".length / cols);
        const padded = "CRYPTANALYSIS".padEnd(rows * cols, "X");
        expect(ciphertext.length).toBe(padded.length);
        expect([...ciphertext].sort().join("")).toBe([...padded].sort().join(""));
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
