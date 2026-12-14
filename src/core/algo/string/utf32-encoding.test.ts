/**
 * utf32-encoding.test.ts - DataView oracle, known byte vectors, endianness and
 * BOM handling, surrogate rejection, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { decodeUtf32, encodeUtf32, scalarCodePoints } from "./utf32-encoding";

function oracleEncode(text: string, endianness: "be" | "le", bom: boolean): number[] {
    const cps = Array.from(text, (ch) => {
        const cp = ch.codePointAt(0)!;
        return cp >= 0xd800 && cp <= 0xdfff ? 0xfffd : cp;
    });
    const buffer = new ArrayBuffer(4 * cps.length + (bom ? 4 : 0));
    const view = new DataView(buffer);
    const le = endianness === "le";
    let offset = 0;
    if (bom) {
        view.setUint32(0, 0xfeff, le);
        offset = 4;
    }
    for (const cp of cps) {
        view.setUint32(offset, cp, le);
        offset += 4;
    }
    return [...new Uint8Array(buffer)];
}

function oracleDecode(bytes: number[], endianness: "be" | "le"): { text: string; invalid: number[] } {
    const buffer = new Uint8Array(bytes).buffer;
    const view = new DataView(buffer);
    let offset = 0;
    let le = endianness === "le";
    if (bytes.length >= 4) {
        const first = view.getUint32(0, false);
        if (first === 0x0000feff) {
            le = false;
            offset = 4;
        } else if (first === 0xfffe0000) {
            le = true;
            offset = 4;
        }
    }
    const valid: number[] = [];
    const invalid: number[] = [];
    for (; offset + 4 <= bytes.length; offset += 4) {
        const cp = view.getUint32(offset, le);
        if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) invalid.push(cp);
        else valid.push(cp);
    }
    return { text: String.fromCodePoint(...valid), invalid };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("UTF-32 encoding", () => {
    it("matches the DataView oracle for both byte orders and BOM choices", () => {
        for (const text of ["", "A", "Hi", "Hi 😀", "Zażółć", "𐍈𝕏"]) {
            for (const endianness of ["be", "le"] as const) {
                for (const bom of [false, true]) {
                    expect(encodeUtf32(text, endianness, bom)).toEqual(
                        oracleEncode(text, endianness, bom),
                    );
                    const decoded = decodeUtf32(encodeUtf32(text, endianness, bom), endianness);
                    expect(decoded).toEqual(oracleDecode(encodeUtf32(text, endianness, bom), endianness));
                    expect(decoded.text).toBe(text);
                }
            }
        }
    });

    it("produces the textbook byte vectors", () => {
        expect(encodeUtf32("A", "be", false)).toEqual([0x00, 0x00, 0x00, 0x41]);
        expect(encodeUtf32("A", "le", false)).toEqual([0x41, 0x00, 0x00, 0x00]);
        expect(encodeUtf32("😀", "be", false)).toEqual([0x00, 0x01, 0xf6, 0x00]);
        expect(encodeUtf32("A", "be", true)).toEqual([0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x41]);
    });

    it("sniffs the byte order from a BOM", () => {
        expect(decodeUtf32(encodeUtf32("héllo", "le", true), "be").text).toBe("héllo");
        expect(decodeUtf32(encodeUtf32("héllo", "be", true), "le").text).toBe("héllo");
    });

    it("rejects surrogate and out-of-range units", () => {
        expect(decodeUtf32([0x00, 0x00, 0xd8, 0x00])).toEqual({ text: "", invalid: [0xd800] });
        expect(decodeUtf32([0x00, 0x11, 0x00, 0x00])).toEqual({ text: "", invalid: [0x110000] });
        expect(scalarCodePoints("A\uD800B")).toEqual([0x41, 0xfffd, 0x42]);
    });

    it("reports the encoded bytes in the final frame", () => {
        const last = collect().at(-1)!;
        expect(last.meta["bytesHex"]).toBe(
            encodeUtf32("Hi 😀", "be", true).map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" "),
        );
        expect(last.meta["decoded"]).toBe("Hi 😀");
        expect(last.meta["roundTrip"]).toBe(true);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
