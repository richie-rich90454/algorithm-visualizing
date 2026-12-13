/**
 * bip32-hd-wallet.test.ts - Independent derivation oracle, hardened versus
 * normal behavior, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bip32-hd-wallet";
import type { VisualFrame } from "@/types";

const GROUP_PRIME = 65537;
const GENERATOR = 3;
const ORDER = GROUP_PRIME - 1;
const HARDENED = 0x80000000;

/** Independent PRF built directly from the documented two-lane FNV mixing. */
function referencePrf(key: number, data: number[]): [number, number] {
    let a = (0x811c9dc5 ^ key) >>> 0;
    let b = (0x9e3779b9 ^ key) >>> 0;
    for (const byte of data) {
        a = Math.imul(a ^ byte, 0x01000193) >>> 0;
        b = Math.imul(b ^ ((byte + 0x5d) & 0xff), 0x85ebca6b) >>> 0;
    }
    a = (a ^ (a >>> 13)) >>> 0;
    a = Math.imul(a, 0x5bd1e995) >>> 0;
    a = (a ^ (a >>> 15)) >>> 0;
    b = (b ^ (b >>> 16)) >>> 0;
    b = Math.imul(b, 0x7feb352d) >>> 0;
    b = (b ^ (b >>> 15)) >>> 0;
    return [a, b];
}

/** Independent modular exponentiation with BigInt. */
function referencePow(base: number, exponent: number): number {
    let result = 1n;
    let factor = BigInt(base);
    let power = BigInt(exponent);
    const modulus = BigInt(GROUP_PRIME);
    while (power > 0n) {
        if (power & 1n) result = (result * factor) % modulus;
        factor = (factor * factor) % modulus;
        power >>= 1n;
    }
    return Number(result);
}

function referencePath(path: string): Array<{ index: number; hardened: boolean }> {
    return path
        .replace(/^m\/?/, "")
        .split("/")
        .filter(Boolean)
        .map((segment) => {
            const hardened = segment.endsWith("'");
            const value = Number.parseInt(segment, 10);
            return { index: (value + (hardened ? HARDENED : 0)) >>> 0, hardened };
        });
}

function referenceLevels(seed: string, path: string): Array<{ key: number; chain: number; publicKey: number }> {
    const seedBytes = Array.from(seed, (character) => character.charCodeAt(0) & 0xff);
    const [masterRaw, masterChain] = referencePrf(0x5eed, seedBytes);
    const levels = [{
        key: masterRaw % ORDER === 0 ? 1 : masterRaw % ORDER,
        chain: masterChain,
        publicKey: 0,
    }];
    levels[0]!.publicKey = referencePow(GENERATOR, levels[0]!.key);
    for (const { index, hardened } of referencePath(path)) {
        const parent = levels[levels.length - 1]!;
        const indexBytes = [index & 0xff, (index >>> 8) & 0xff, (index >>> 16) & 0xff, (index >>> 24) & 0xff];
        const data = hardened
            ? [0x00, parent.key & 0xff, (parent.key >>> 8) & 0xff, ...indexBytes]
            : [parent.publicKey & 0xff, (parent.publicKey >>> 8) & 0xff, (parent.publicKey >>> 16) & 0xff, ...indexBytes];
        const [left, right] = referencePrf(parent.chain, data);
        const key = ((left % ORDER) + parent.key) % ORDER;
        levels.push({ key, chain: right, publicKey: referencePow(GENERATOR, key) });
    }
    return levels;
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe((frame.meta["rows"] as number) * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        for (const entity of frame.entities) {
            expect(entity.x).toBe(0);
            expect(entity.y).toBe(0);
        }
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

describe("BIP32 HD wallet derivation", () => {
    it("matches an independent derivation for several seeds and paths", () => {
        const cases: Array<[string, string]> = [
            ["algorithm-visualizing", "m/0'/1/2"],
            ["seed", "m/44'/0'/0'/0/7"],
            ["another seed", "m/1/2/3"],
            ["x", "m"],
        ];
        for (const [seed, path] of cases) {
            const frames = framesFor({ seed, path });
            checkFrames(frames, path === "m/0'/1/2" && seed === "algorithm-visualizing");
            const final = frames.at(-1)!;
            const expected = referenceLevels(seed, path);
            expect(final.meta["keys"]).toEqual(expected.map((level) => level.key));
            expect(final.meta["chains"]).toEqual(expected.map((level) => level.chain));
            expect(final.meta["publicKeys"]).toEqual(expected.map((level) => level.publicKey));
        }
    });

    it("gives different children for hardened and normal indexes", () => {
        const hardened = framesFor({ seed: "same", path: "m/1'" }).at(-1)!;
        const normal = framesFor({ seed: "same", path: "m/1" }).at(-1)!;
        expect(hardened.meta["keys"]).not.toEqual(normal.meta["keys"]);
    });

    it("keeps every public key equal to g^key in the toy group", () => {
        const final = framesFor({ seed: "check", path: "m/3/4'" }).at(-1)!;
        const keys = final.meta["keys"] as number[];
        const publicKeys = final.meta["publicKeys"] as number[];
        keys.forEach((key, index) => {
            expect(publicKeys[index]).toBe(referencePow(GENERATOR, key));
        });
    });

    it("is deterministic across runs", () => {
        const first = framesFor({ seed: "repeat", path: "m/5/6" }).at(-1)!;
        const second = framesFor({ seed: "repeat", path: "m/5/6" }).at(-1)!;
        expect(first.meta["keys"]).toEqual(second.meta["keys"]);
        expect(first.meta["chains"]).toEqual(second.meta["chains"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
