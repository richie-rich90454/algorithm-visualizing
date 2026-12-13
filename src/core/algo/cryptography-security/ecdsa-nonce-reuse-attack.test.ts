/**
 * ecdsa-nonce-reuse-attack.test.ts - Independent ECDSA verification of both
 * signatures, key recovery checks, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ecdsa-nonce-reuse-attack";
import type { VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

function modValue(value: number, modulus: number): number {
    return ((value % modulus) + modulus) % modulus;
}

function inv(value: number, modulus: number): number {
    for (let i = 1; i < modulus; i += 1) {
        if (modValue(value * i, modulus) === 1) return i;
    }
    return 0;
}

function add(p: Point | null, q: Point | null, a: number, prime: number): Point | null {
    if (!p) return q;
    if (!q) return p;
    let slope: number;
    if (p.x === q.x) {
        if ((p.y + q.y) % prime === 0) return null;
        slope = (modValue(3 * p.x * p.x + a, prime) * inv(p.y * 2, prime)) % prime;
    } else {
        slope = (modValue(q.y - p.y, prime) * inv(modValue(q.x - p.x, prime), prime)) % prime;
    }
    const x = modValue(slope * slope - p.x - q.x, prime);
    const y = modValue(slope * (p.x - x) - p.y, prime);
    return { x, y };
}

function mul(k: number, point: Point | null, a: number, prime: number): Point | null {
    let result: Point | null = null;
    let addend = point;
    let scalar = k;
    while (scalar > 0) {
        if (scalar & 1) result = add(result, addend, a, prime);
        addend = add(addend, addend, a, prime);
        scalar >>= 1;
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Textbook ECDSA verification, independent of the attack. */
function verifies(
    z: number,
    r: number,
    s: number,
    generator: Point,
    publicKey: Point,
    a: number,
    prime: number,
    n: number,
): boolean {
    if (r === 0 || s === 0) return false;
    const w = inv(s, n);
    const u1 = modValue(z * w, n);
    const u2 = modValue(r * w, n);
    const point = add(mul(u1, generator, a, prime), mul(u2, publicKey, a, prime), a, prime);
    return point !== null && modValue(point.x, n) === r;
}

describe("EcdsaNonceReuseAttack", () => {
    it("produces two signatures that pass independent ECDSA verification", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const setup = frames[0] as VisualFrame;
        const keys = frames[1] as VisualFrame;
        const generator = { x: Number(setup.meta["genX"]), y: Number(setup.meta["genY"]) };
        const publicKey = { x: Number(keys.meta["publicX"]), y: Number(keys.meta["publicY"]) };
        const a = Number(setup.meta["a"]);
        const prime = Number(setup.meta["prime"]);
        const n = Number(setup.meta["order"]);

        const sig1 = frames[3] as VisualFrame;
        const sig2 = frames[4] as VisualFrame;
        const r = Number(sig1.meta["r"]);
        expect(verifies(Number(sig1.meta["z1"]), r, Number(sig1.meta["s1"]), generator, publicKey, a, prime, n)).toBe(true);
        expect(verifies(Number(sig2.meta["z2"]), r, Number(sig2.meta["s2"]), generator, publicKey, a, prime, n)).toBe(true);
    });

    it("recovers the signing key and the nonce", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const keys = frames[1] as VisualFrame;
        const nonceFrame = frames[5] as VisualFrame;
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect(Number(final["recoveredNonce"])).toBe(Number(keys.meta["nonce"]));
        expect(Number(final["recoveredKey"])).toBe(Number(keys.meta["privateKey"]));
        expect(Number(nonceFrame.meta["recoveredNonce"])).toBe(Number(keys.meta["nonce"]));
        expect(final["matches"]).toBe(true);
    });

    it("works for several keys and nonces", () => {
        for (const input of [
            { privateKey: 3, nonce: 4, z1: 2, z2: 9 },
            { privateKey: 12, nonce: 5, z1: 7, z2: 1 },
            { privateKey: 5, nonce: 9, z1: 1, z2: 8 },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const keys = frames[1] as VisualFrame;
            const final = (frames[frames.length - 1] as VisualFrame).meta;
            expect(final["matches"]).toBe(true);
            expect(Number(final["recoveredKey"])).toBe(Number(keys.meta["privateKey"]));
            expect(Number(final["recoveredNonce"])).toBe(Number(keys.meta["nonce"]));
        }
    });

    it("produces identical frames on repeated runs", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
