/**
 * honey-encryption.test.ts - Round trip over the whole PIN space, candidate
 * plausibility, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { decryptPin, encryptPin, keystream, pinDigits, pinSeed } from "./honey-encryption";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
        expect(frame.meta).toBeDefined();
    });
    expect(seenLines.size).toBe(mod.pseudocode?.length);
}

describe("Honey encryption (toy)", () => {
    it("round-trips every PIN in the message space", () => {
        for (let pin = 0; pin < 10000; pin += 1) {
            const ciphertext = encryptPin(pin);
            expect(ciphertext.length).toBe(4);
            expect(decryptPin(ciphertext, pin)).toBe(pin);
        }
    });

    it("returns a plausible four-digit PIN for every wrong guess", () => {
        const ciphertext = encryptPin(4271);
        const candidates = new Set<number>();
        for (let guess = 0; guess < 10000; guess += 1) {
            const candidate = decryptPin(ciphertext, guess);
            expect(Number.isInteger(candidate)).toBe(true);
            expect(candidate).toBeGreaterThanOrEqual(0);
            expect(candidate).toBeLessThanOrEqual(9999);
            expect(pinDigits(candidate).length).toBe(4);
            candidates.add(candidate);
        }
        // A four-digit message space can only offer so many decoys, but a wrong
        // key must never collapse to a single error value.
        expect(candidates.size).toBeGreaterThan(5000);
    });

    it("produces deterministic keystream digits in range", () => {
        for (const pin of [0, 1, 4271, 9999]) {
            const seed = pinSeed(pin);
            expect(pinSeed(pin)).toBe(seed);
            const stream = keystream(seed, 8);
            expect(stream.length).toBe(8);
            expect(stream.every((digit) => Number.isInteger(digit) && digit >= 0 && digit <= 9)).toBe(true);
            expect(keystream(seed, 8)).toEqual(stream);
        }
        expect(pinSeed(1234)).not.toBe(pinSeed(4321));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["phase"]).toBe("done");
        expect(final?.["candidate"]).toBe("4271");
        expect((final?.["candidates"] as string[]).length).toBeGreaterThan(1);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
