/** JavaScript's own UTF-16 string as the oracle, plus frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./utf16-encoding";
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
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    }
}

function units(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["units"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

/** JavaScript strings already store UTF-16, so charCodeAt is an independent oracle. */
function oracle(text: string): number[] {
    return Array.from({ length: text.length }, (_, index) => text.charCodeAt(index));
}

describe("UTF-16 Encoding", () => {
    for (const text of ["A", "€", "😀", "A€😀", "héllo", "", "ab😀cd"]) {
        it(`encodes ${JSON.stringify(text)}`, () => {
            const result = units({ text });
            expect(result).toEqual(oracle(text));
            expect(String.fromCharCode(...result)).toBe(text);
        });
    }

    it("uses a high surrogate in D800-DBFF and a low surrogate in DC00-DFFF", () => {
        const result = units({ text: "😀" });
        expect(result.length).toBe(2);
        expect(result[0]).toBeGreaterThanOrEqual(0xd800);
        expect(result[0]).toBeLessThanOrEqual(0xdbff);
        expect(result[1]).toBeGreaterThanOrEqual(0xdc00);
        expect(result[1]).toBeLessThanOrEqual(0xdfff);
    });

    it("replaces a lone surrogate with U+FFFD", () => {
        expect(units({ text: String.fromCharCode(0xd800) })).toEqual([0xfffd]);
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
