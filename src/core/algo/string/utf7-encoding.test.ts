/** Independent UTF-7 decoder, known vector, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./utf7-encoding";
import type { VisualFrame } from "@/types";

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

// Independent oracle: decode UTF-7 straight from the RFC definition.
function refDecode(encoded: string): string {
    let out = "";
    let i = 0;
    while (i < encoded.length) {
        const ch = encoded[i] ?? "";
        if (ch !== "+") {
            out += ch;
            i += 1;
            continue;
        }
        if (encoded[i + 1] === "-") {
            out += "+";
            i += 2;
            continue;
        }
        const bits: number[] = [];
        i += 1;
        while (i < encoded.length) {
            const value = BASE64.indexOf(encoded[i] ?? "");
            if (value < 0) break;
            for (let k = 5; k >= 0; k -= 1) bits.push((value >> k) & 1);
            i += 1;
        }
        if (encoded[i] === "-") i += 1;
        const usable = bits.length - (bits.length % 16);
        for (let start = 0; start < usable; start += 16) {
            let unit = 0;
            for (let k = 0; k < 16; k += 1) unit = (unit << 1) | (bits[start + k] ?? 0);
            out += String.fromCharCode(unit);
        }
    }
    return out;
}

function encodedOf(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["encoded"] ?? "\u0000");
}

const CASES = ["", "plain text", "café", "日本語", "emoji 😀", "+++", "a+b", "Hi Mom -☺-!"];

describe("UTF-7 Encoding", () => {
    it("matches the RFC 2152 worked example", () => {
        expect(encodedOf({ text: "Hi Mom -☺-!" })).toBe("Hi Mom -+Jjo--!");
    });

    for (const text of CASES) {
        it(`round-trips the oracle decoder for ${JSON.stringify(text)}`, () => {
            expect(refDecode(encodedOf({ text }))).toBe(text);
        });

        it(`stays ASCII for ${JSON.stringify(text)}`, () => {
            for (const ch of encodedOf({ text })) expect(ch.charCodeAt(0)).toBeLessThan(128);
        });
    }

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range", () => {
        for (const text of CASES) checkFrames([...mod.run({ text })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
