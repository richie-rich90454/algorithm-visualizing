/** Independent byte-wise oracle, decode round-trip, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./percent-encoding";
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
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

function encoded(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["encoded"] ?? "");
}

/** Oracle written directly from the RFC 3986 unreserved set, independent of the module. */
function oracle(text: string): string {
    const safe = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~");
    let result = "";
    for (const byte of new TextEncoder().encode(text)) {
        const char = String.fromCharCode(byte);
        result += safe.has(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
    }
    return result;
}

describe("Percent-Encoding", () => {
    for (const text of ["a b&c/é", "", "abcXYZ019-._~", "?q=1&r=2", "😀!", "100%"]) {
        it(`matches the oracle for ${JSON.stringify(text)}`, () => {
            const result = encoded({ text });
            expect(result).toBe(oracle(text));
            expect(decodeURIComponent(result)).toBe(text);
        });
    }

    it("escapes reserved and non-ASCII bytes", () => {
        expect(encoded({ text: " " })).toBe("%20");
        expect(encoded({ text: "é" })).toBe("%C3%A9");
        expect(encoded({ text: "/" })).toBe("%2F");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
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
