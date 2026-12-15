/**
 * tap-code.test.ts – Independent grid oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import tapCode from "./tap-code";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent oracle that counts grid coordinates directly. */
function oracle(text: string): string {
    const alphabet = "ABCDEFGHIJLMNOPQRSTUVWXYZ";
    const taps: string[] = [];
    for (const char of text.toUpperCase()) {
        if (char < "A" || char > "Z") {
            continue;
        }
        const index = alphabet.indexOf(char === "K" ? "C" : char);
        const row = Math.floor(index / 5) + 1;
        const col = (index % 5) + 1;
        taps.push(`${".".repeat(row)} ${".".repeat(col)}`);
    }
    return taps.join(" / ");
}

describe("TapCode", () => {
    it("matches the independent oracle on several inputs", () => {
        for (const text of ["", "A", "HELLO", "KILO", "Tap code", "Zz 11"]) {
            const frames = collect(tapCode.run({ text }));
            expect(frames[frames.length - 1]?.meta["taps"]).toBe(oracle(text));
        }
    });

    it("signals HELLO with the expected knock pattern", () => {
        const frames = collect(tapCode.run({ text: "HELLO" }));
        expect(frames[frames.length - 1]?.meta["taps"]).toBe(
            ".. ... / . ..... / ... . / ... . / ... ....",
        );
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(tapCode.run(tapCode.defaultInput));
        const lineCount = tapCode.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(tapCode.run(tapCode.defaultInput));
        const second = collect(tapCode.run(tapCode.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
