/**
 * verifiable-random-function.test.ts - Independent FNV and modular
 * exponentiation oracle, completeness, tamper rejection, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { vrfProve, vrfVerify } from "./verifiable-random-function";
import type { VisualFrame } from "@/types";

const P = 23;
const Q = 11;
const G = 2;

function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    for (let e = exponent; e > 0; e = Math.floor(e / 2)) {
        if (e % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
    }
    return result;
}

function fnv(text: string): number {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

interface Proof {
    h: number;
    gamma: number;
    c: number;
    s: number;
    output: string;
}

/** Independent verification straight from the protocol equations. */
function oracleVerify(alpha: string, publicKey: number, proof: Proof): boolean {
    const h = modPow(G, 1 + (fnv(`alpha:${alpha}`) % (Q - 1)), P);
    const c = ((proof.c % Q) + Q) % Q;
    const negative = (Q - c) % Q;
    const u1 = (modPow(G, proof.s, P) * modPow(publicKey, negative, P)) % P;
    const u2 = (modPow(h, proof.s, P) * modPow(proof.gamma, negative, P)) % P;
    return fnv(`challenge:${G}:${h}:${proof.gamma}:${u1}:${u2}`) % Q === c;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(6);
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Verifiable random function", () => {
    it("produces proofs that both the module and the oracle accept", () => {
        for (const alpha of ["hello", "", "alpha beta", "12345"]) {
            for (const secret of [1, 5, 7, 10]) {
                const publicKey = modPow(G, secret % Q, P);
                const proof = vrfProve(alpha, secret);
                expect(vrfVerify(alpha, publicKey, proof)).toBe(true);
                expect(oracleVerify(alpha, publicKey, proof)).toBe(true);
            }
        }
    });

    it("rejects wrong inputs and tampered proofs", () => {
        const proof = vrfProve("hello", 7);
        const publicKey = modPow(G, 7, P);
        expect(vrfVerify("hellp", publicKey, proof)).toBe(false);
        expect(vrfVerify("hello", modPow(G, 6, P), proof)).toBe(false);
        expect(vrfVerify("hello", publicKey, { ...proof, s: (proof.s + 1) % Q })).toBe(false);
        expect(vrfVerify("hello", publicKey, { ...proof, gamma: (proof.gamma % P) + 1 > P ? 1 : proof.gamma + 1 })).toBe(false);
        expect(vrfVerify("hello", publicKey, { ...proof, c: (proof.c + 1) % Q })).toBe(false);
    });

    it("is deterministic and gives distinct outputs for distinct inputs", () => {
        expect(vrfProve("hello", 7)).toEqual(vrfProve("hello", 7));
        expect(vrfProve("hello", 7).output).not.toBe(vrfProve("world", 7).output);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(frames[frames.length - 1]!.meta["verified"]).toBe(true);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
