/**
 * ean-13-barcode.test.ts – Independent decoder oracle, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import ean13 from "./ean-13-barcode";

const L = [
    "0001101",
    "0011001",
    "0010011",
    "0111101",
    "0100011",
    "0110001",
    "0101111",
    "0111011",
    "0110111",
    "0001011",
];
const G = [
    "0100111",
    "0110011",
    "0011011",
    "0100001",
    "0011101",
    "0111001",
    "0000101",
    "0010001",
    "0001001",
    "0010111",
];
const R = [
    "1110010",
    "1100110",
    "1101100",
    "1000010",
    "1011100",
    "1001110",
    "1010000",
    "1000100",
    "1001000",
    "1110100",
];
const PARITY = [
    "LLLLLL",
    "LLGLGG",
    "LLGGLG",
    "LLGGGL",
    "LGLLGG",
    "LGGLLG",
    "LGGGLL",
    "LGLGLG",
    "LGLGGL",
    "LGGLGL",
];

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 5000) throw new Error("generator did not terminate");
    }
    return frames;
}

/**
 * Independent decoder: read the 95 bits back into thirteen digits without
 * reusing the encoder's control flow.
 */
function decode(bits: string): string {
    if (bits.length !== 95) throw new Error(`expected 95 bits, got ${bits.length}`);
    if (bits.slice(0, 3) !== "101") throw new Error("bad start guard");
    if (bits.slice(45, 50) !== "01010") throw new Error("bad center guard");
    if (bits.slice(92) !== "101") throw new Error("bad end guard");

    let parity = "";
    const digits: number[] = [];
    for (let i = 0; i < 6; i += 1) {
        const group = bits.slice(3 + i * 7, 10 + i * 7);
        const l = L.indexOf(group);
        const g = G.indexOf(group);
        if (l >= 0) {
            digits.push(l);
            parity += "L";
        } else if (g >= 0) {
            digits.push(g);
            parity += "G";
        } else {
            throw new Error(`left group ${i} is not L or G: ${group}`);
        }
    }
    for (let i = 0; i < 6; i += 1) {
        const group = bits.slice(50 + i * 7, 57 + i * 7);
        const r = R.indexOf(group);
        if (r < 0) throw new Error(`right group ${i} is not R: ${group}`);
        digits.push(r);
    }
    const first = PARITY.indexOf(parity);
    if (first < 0) throw new Error(`unknown parity ${parity}`);
    return `${first}${digits.join("")}`;
}

/** The alternating 1-3 checksum of a full thirteen-digit code. */
function weightedSum(code: string): number {
    let sum = 0;
    for (let i = 0; i < 13; i += 1) sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3);
    return sum;
}

describe("EAN-13 Barcode", () => {
    for (const digits of ["590123412345", "400638133393", "978030640615", "000000000000"]) {
        it(`round-trips ${digits}`, () => {
            const frames = collect(ean13.run({ digits }));
            const bits = String(frames[frames.length - 1]?.meta["bits"]);
            const code = decode(bits);
            expect(code.slice(0, 12)).toBe(digits);
            expect(weightedSum(code) % 10).toBe(0);
        });
    }

    it("matches the known 5901234123457 vector", () => {
        const frames = collect(ean13.run({ digits: "590123412345" }));
        const last = frames[frames.length - 1];
        expect(last?.meta["digits"]).toBe("5901234123457");
        expect(last?.meta["check"]).toBe(7);
        expect(String(last?.meta["bits"]).length).toBe(95);
    });

    it("keeps frames well shaped and references every pseudocode line", () => {
        const frames = collect(ean13.run(ean13.defaultInput));
        const lineCount = ean13.pseudocode?.length ?? 0;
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
        const generator = ean13.run(ean13.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(collect(ean13.run(ean13.defaultInput)))).toBe(
            JSON.stringify(collect(ean13.run(ean13.defaultInput))),
        );
    });
});
