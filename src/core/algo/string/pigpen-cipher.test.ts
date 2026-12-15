/**
 * pigpen-cipher.test.ts – Bijection, round trip, passthrough, frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import pigpen from "./pigpen-cipher";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function finalMeta(text: string): VisualFrame["meta"] {
    const frames = collect(pigpen.run({ text }));
    return frames[frames.length - 1]?.meta ?? {};
}

describe("Pigpen Cipher", () => {
    it("is a bijection on the alphabet", () => {
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        expect(finalMeta(alphabet)["decoded"]).toBe(alphabet);
        const symbols = alphabet.split("").map((letter) => String(finalMeta(letter)["ciphertext"]));
        expect(new Set(symbols).size).toBe(26);
    });

    it("marks the second pass with a dot", () => {
        const first = "ABCDEFGH".split("").map((letter) => String(finalMeta(letter)["ciphertext"]));
        const second = "STUVWXYZ".split("").map((letter) => String(finalMeta(letter)["ciphertext"]));
        first.forEach((symbol, index) => {
            expect(second[index]).toBe(`${symbol}·`);
        });
    });

    for (const text of ["HELLO WORLD", "A", "Z", "PIGPEN 123!", ""]) {
        it(`round-trips ${JSON.stringify(text)}`, () => {
            expect(finalMeta(text)["decoded"]).toBe(text.toUpperCase());
        });
    }

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(pigpen.run(pigpen.defaultInput));
        const lineCount = pigpen.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic and terminates", () => {
        const generator = pigpen.run(pigpen.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(pigpen.run(pigpen.defaultInput)))).toBe(
            JSON.stringify(collect(pigpen.run(pigpen.defaultInput))),
        );
    });
});
