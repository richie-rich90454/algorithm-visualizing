/**
 * bech32-address.test.ts - Independent encoder, checksum verification,
 * corruption rejection, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bech32-address";
import type { VisualFrame } from "@/types";

const ALPHABET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

/** Independent polynomial evaluation with explicit generator terms. */
function residue(values: number[]): number {
    let checksum = 1;
    for (const value of values) {
        const top = checksum >>> 25;
        checksum = ((checksum & 0x1ffffff) << 5) ^ value;
        if (top & 1) checksum ^= 0x3b6a57b2;
        if (top & 2) checksum ^= 0x26508e6d;
        if (top & 4) checksum ^= 0x1ea119fa;
        if (top & 8) checksum ^= 0x3d4233dd;
        if (top & 16) checksum ^= 0x2a1462b3;
        checksum >>>= 0;
    }
    return checksum >>> 0;
}

/** Independent encoder built from the BIP-173 definition. */
function encode(hrp: string, bytes: number[]): string {
    const expansion = [
        ...[...hrp].map((character) => character.charCodeAt(0) >> 5),
        0,
        ...[...hrp].map((character) => character.charCodeAt(0) & 31),
    ];
    const groups: number[] = [];
    let accumulator = 0;
    let bits = 0;
    for (const byte of bytes) {
        accumulator = (accumulator << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            groups.push((accumulator >>> bits) & 31);
        }
    }
    if (bits > 0) {
        groups.push((accumulator << (5 - bits)) & 31);
    }
    const residueValue = residue([...expansion, ...groups, 0, 0, 0, 0, 0, 0]) ^ 1;
    const checksum = Array.from(
        { length: 6 },
        (_, index) => (residueValue >>> (5 * (5 - index))) & 31,
    );
    return `${hrp}1${[...groups, ...checksum].map((group) => ALPHABET[group]).join("")}`;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(1);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Bech32Address", () => {
    it("matches an independent encoder on several payloads", () => {
        const cases = [
            mod.defaultInput as { hrp: string; bytes: number[] },
            { hrp: "tb", bytes: [0] },
            { hrp: "bc", bytes: [255, 0, 128, 42] },
            { hrp: "ln", bytes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            const expected = encode(testCase.hrp, testCase.bytes);
            expect(final.meta["address"]).toBe(expected);
            expect(final.meta["valid"]).toBe(true);
            expect(final.meta["done"]).toBe(true);
        }
    });

    it("produces a checksum whose full-string residue is one", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const address = String(frames[frames.length - 1]?.meta["address"]);
        const separator = address.lastIndexOf("1");
        const hrp = address.slice(0, separator);
        const expansion = [
            ...[...hrp].map((character) => character.charCodeAt(0) >> 5),
            0,
            ...[...hrp].map((character) => character.charCodeAt(0) & 31),
        ];
        const values = [...address.slice(separator + 1)].map((character) =>
            ALPHABET.indexOf(character),
        );
        expect(residue([...expansion, ...values])).toBe(1);
    });

    it("rejects a single corrupted character", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const address = String(frames[frames.length - 1]?.meta["address"]);
        for (let position = 0; position < address.length; position += 1) {
            const original = address[position]!;
            const replacement = original === "q" ? "p" : "q";
            const corrupted =
                address.slice(0, position) + replacement + address.slice(position + 1);
            const separator = corrupted.lastIndexOf("1");
            const hrp = corrupted.slice(0, separator);
            const expansion = [
                ...[...hrp].map((character) => character.charCodeAt(0) >> 5),
                0,
                ...[...hrp].map((character) => character.charCodeAt(0) & 31),
            ];
            const values = [...corrupted.slice(separator + 1)].map((character) =>
                ALPHABET.indexOf(character),
            );
            if (values.includes(-1)) {
                continue;
            }
            expect(residue([...expansion, ...values])).not.toBe(1);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
