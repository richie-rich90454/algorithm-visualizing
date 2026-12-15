/** Naive window rehash oracle, frame shape, determinism, and termination for buzhash. */
import { describe, expect, it } from "vitest";
import mod from "./buzhash";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function splitmix32(seed: number): number {
    let z = (seed + 0x9e3779b9) >>> 0;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
}

function tableValue(byte: number): number {
    return splitmix32(Math.imul(byte + 1, 0x9e3779b1) >>> 0);
}

function rotl32(value: number, shift: number): number {
    const s = shift & 31;
    if (s === 0) return value >>> 0;
    return ((value << s) | (value >>> (32 - s))) >>> 0;
}

function naiveWindowHash(codes: number[], start: number, length: number): number {
    let h = 0;
    for (let k = 0; k < length; k += 1) h = (rotl32(h, 1) ^ tableValue(codes[start + k] as number)) >>> 0;
    return h;
}

describe("Buzhash Rolling Hash", () => {
    const cases = [
        { text: "abracadabra", window: 4 },
        { text: "abracadabra", window: 1 },
        { text: "abracadabra", window: 11 },
        { text: "aaaa", window: 2 },
        { text: "mississippi", window: 5 },
    ];

    for (const { text, window } of cases) {
        it(`matches a fresh hash of every window (${text}, n=${window})`, () => {
            const frames = [...mod.run({ text, window })];
            checkFrames(frames, text === "abracadabra" && window === 4);
            const all = frames[frames.length - 1]?.meta["all"] as number[];
            const codes = text.split("").map((char) => char.charCodeAt(0) & 0xff);
            const expected: number[] = [];
            for (let start = 0; start + window <= text.length; start += 1) {
                expected.push(naiveWindowHash(codes, start, window));
            }
            expect(all).toEqual(expected);
        });
    }

    it("keeps every recorded prefix consistent with the incremental hash", () => {
        const frames = [...mod.run({ text: "rolling-hash", window: 3 })];
        const all = frames[frames.length - 1]?.meta["all"] as number[];
        const codes = "rolling-hash".split("").map((char) => char.charCodeAt(0) & 0xff);
        all.forEach((value, index) => expect(value).toBe(naiveWindowHash(codes, index, 3)));
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
