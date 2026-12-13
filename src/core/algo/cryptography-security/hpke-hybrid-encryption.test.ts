/** hpke-hybrid-encryption.test.ts - Independent DH reference, round trip, tamper detection, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { hpkeRoundTrip } from "./hpke-hybrid-encryption";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

/** Straightforward repeated multiplication, written independently of the module. */
function slowPow(base: number, exponent: number, modulus: number): number {
    let value = 1;
    for (let i = 0; i < exponent; i += 1) value = (value * base) % modulus;
    return value;
}

describe("HPKE hybrid encryption", () => {
    it("agrees on the Diffie-Hellman secret by an independent repeated-multiplication reference", () => {
        for (const receiverSecret of [3, 17, 37, 96]) {
            const result = hpkeRoundTrip({ receiverSecret });
            expect(result.dhSender).toBe(result.dhReceiver);
            expect(result.dhSender).toBe(slowPow(slowPow(5, 13, 97), receiverSecret, 97));
            expect(result.pkReceiver).toBe(slowPow(5, receiverSecret, 97));
            expect(result.pkEphemeral).toBe(slowPow(5, 13, 97));
        }
    });

    it("round-trips the plaintext and derives the same key on both sides", () => {
        const plaintext = [200, 1, 0, 255, 42];
        const result = hpkeRoundTrip({ plaintext });
        expect(result.verified).toBe(true);
        expect(result.recovered).toEqual(plaintext);
        expect(result.ciphertext).not.toEqual(plaintext);
        expect(result.kemSecret).toBeGreaterThanOrEqual(0);
        expect(result.exporterSecret).toBeGreaterThanOrEqual(0);
    });

    it("rejects tampered ciphertext and a different recipient secret", () => {
        const good = hpkeRoundTrip({});
        const tampered = hpkeRoundTrip({ tamper: true });
        expect(tampered.verified).toBe(false);
        expect(tampered.recovered).not.toEqual(good.recovered);
        const wrongKey = hpkeRoundTrip({ receiverSecret: 38 });
        expect(wrongKey.pkReceiver).not.toBe(good.pkReceiver);
        expect(wrongKey.dhSender).toBe(wrongKey.dhReceiver);
        expect(wrongKey.kemSecret).not.toBe(good.kemSecret);
    });

    it("is deterministic and emits well-formed frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["verified"]).toBe(1);
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("reports a rejection when the ciphertext is tampered", () => {
        const frames = [...mod.run({ ...(mod.defaultInput as object), tamper: true })];
        checkFrames(frames);
        expect(frames[frames.length - 1]!.meta["verified"]).toBe(0);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
