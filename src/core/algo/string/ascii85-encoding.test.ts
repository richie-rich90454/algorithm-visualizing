/** Independent decoder round-trip, known vectors, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./ascii85-encoding";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("cell");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

/** Independent decoder: rebuild each 32-bit group from base-85 digits. */
function decode(encoded: string): string {
    const out: number[] = [];
    let group: number[] = [];
    for (const char of encoded) {
        if (char === "z" && group.length === 0) {
            out.push(0, 0, 0, 0);
            continue;
        }
        group.push(char.charCodeAt(0) - 33);
        if (group.length === 5) {
            let value = 0;
            for (const digit of group) value = value * 85 + digit;
            out.push((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
            group = [];
        }
    }
    if (group.length > 0) {
        const kept = group.length;
        while (group.length < 5) group.push(84);
        let value = 0;
        for (const digit of group) value = value * 85 + digit;
        const bytes = [
            (value >>> 24) & 255,
            (value >>> 16) & 255,
            (value >>> 8) & 255,
            value & 255,
        ];
        out.push(...bytes.slice(0, kept - 1));
    }
    return new TextDecoder().decode(Uint8Array.from(out));
}

function encoded(input: unknown): string {
    const frames = [...mod.run(input)];
    return String(frames[frames.length - 1]?.meta["output"] ?? "");
}

describe("ASCII85 Encoding", () => {
    it('matches the classic vector for "Man "', () => {
        expect(encoded({ text: "Man " })).toBe("9jqo^");
    });

    it("shortens a full zero group to z", () => {
        const text = String.fromCharCode(0, 0, 0, 0, 65);
        const result = encoded({ text });
        expect(result.startsWith("z")).toBe(true);
        expect(decode(result)).toBe(text);
    });

    for (const text of ["", "a", "ab", "abc", "abcd", "Hello!", "Hello, world!", "😀é"]) {
        it(`round-trips ${JSON.stringify(text)}`, () => {
            const result = encoded({ text });
            expect(decode(result)).toBe(text);
        });
    }

    it("only emits characters in the printable range", () => {
        const result = encoded({ text: "The quick brown fox!" });
        for (const char of result) {
            const code = char.charCodeAt(0);
            expect(code === 122 || (code >= 33 && code <= 117)).toBe(true);
        }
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
