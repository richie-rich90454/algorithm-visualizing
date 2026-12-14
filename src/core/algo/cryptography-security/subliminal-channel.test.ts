/**
 * subliminal-channel.test.ts - Independent Schnorr check, recovery, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./subliminal-channel";
import type { VisualFrame } from "@/types";

const P = 23;
const G = 2;
const Q = 11;
const X = 6;

function fnv(bytes: number[]): number {
    let acc = 2166136261;
    for (const b of bytes) acc = Math.imul(acc ^ b, 16777619) >>> 0;
    return acc >>> 0;
}
function textBytes(text: string): number[] {
    return [...text].map((c) => c.charCodeAt(0) & 0xff);
}
function pow(base: number, exponent: number): number {
    let result = 1;
    for (let i = 0; i < exponent; i += 1) result = (result * base) % P;
    return result;
}
function nonce(hidden: string): number {
    return (fnv([X, ...textBytes(hidden)]) % (Q - 1)) + 1;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("SubliminalChannel", () => {
    it("produces an ordinary valid Schnorr signature", () => {
        const frames = [...mod.run({ covert: "BUY", message: "TRANSFER 10", candidates: ["BUY", "SELL", "HOLD"] })];
        checkFrames(frames);
        const verify = frames.find((frame) => frame.meta["stage"] === "verify")!;
        expect(verify.meta["valid"]).toBe(true);
        expect(verify.meta["left"]).toBe(verify.meta["right"]);

        // The receiver's nonce rule reproduces the published commitment.
        const commitment = frames.find((frame) => frame.meta["stage"] === "commitment")!.meta["commitment"];
        expect(pow(G, nonce("BUY"))).toBe(commitment);
        // And the signature equation holds with the public key.
        const response = frames.find((frame) => frame.meta["stage"] === "response")!.meta["response"] as number;
        const challenge = frames.find((frame) => frame.meta["stage"] === "challenge")!.meta["challenge"] as number;
        expect(pow(G, response)).toBe((Number(commitment) * pow(pow(G, X), challenge)) % P);
    });

    it("recovers every candidate that was hidden", () => {
        for (const hidden of ["BUY", "SELL", "HOLD"]) {
            const frames = [...mod.run({ covert: hidden, message: "M", candidates: ["BUY", "SELL", "HOLD"] })];
            const matches = frames.filter((frame) => frame.meta["stage"] === "test" && frame.meta["matches"] === true);
            expect(matches.length).toBe(1);
            expect(matches[0]!.meta["candidate"]).toBe(hidden);
            expect(frames[frames.length - 1]!.meta["recovered"]).toBe(hidden);
        }
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
