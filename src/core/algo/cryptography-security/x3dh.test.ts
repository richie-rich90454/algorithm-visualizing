/** x3dh.test.ts - Independent two-sided key derivation, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./x3dh";
import type { VisualFrame } from "@/types";

const MOD = 23;
const G = 5;

function powMod(base: number, exp: number): number {
    let acc = 1;
    for (let i = 0; i < exp; i += 1) acc = (acc * base) % MOD;
    return acc;
}

/** Independent FNV-1a over the decimal shared values. */
function fnv(values: number[]): number {
    let hash = 2166136261;
    for (const value of values) {
        for (const ch of String(value)) {
            hash ^= ch.charCodeAt(0);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
    }
    return hash >>> 0;
}

/** Bob's side of the handshake, computed from private keys and Alice's public keys. */
function bobSecret(includeOpk: boolean): number {
    const ikAPub = powMod(G, 4);
    const ekAPub = powMod(G, 5);
    const dh1 = powMod(ikAPub, 3);
    const dh2 = powMod(ekAPub, 6);
    const dh3 = powMod(ekAPub, 3);
    const dh4 = includeOpk ? powMod(ekAPub, 7) : 0;
    return fnv(includeOpk ? [dh1, dh2, dh3, dh4] : [dh1, dh2, dh3]);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(6);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("X3DH", () => {
    it("derives the same secret on both sides", () => {
        for (const includeOpk of [true, false]) {
            const frames = [...mod.run({ includeOneTimePrekey: includeOpk })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["agree"]).toBe(true);
            expect(meta?.["aliceSecret"]).toBe(meta?.["bobSecret"]);
            expect(meta?.["aliceSecret"]).toBe(bobSecret(includeOpk));
        }
    });

    it("changes the secret when the one-time prekey is dropped", () => {
        const withOpk = [...mod.run({ includeOneTimePrekey: true })];
        const withoutOpk = [...mod.run({ includeOneTimePrekey: false })];
        const a = withOpk[withOpk.length - 1]?.meta["aliceSecret"];
        const b = withoutOpk[withoutOpk.length - 1]?.meta["aliceSecret"];
        expect(a).not.toBe(b);
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
