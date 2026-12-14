/** Known-width table as an independent oracle, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./east-asian-width";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function width(text: string): number {
    const final = frames({ text }).at(-1) as VisualFrame;
    return final.meta["total"] as number;
}

describe("East Asian Display Width", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("matches known display widths", () => {
        expect(width("")).toBe(0);
        expect(width("abc")).toBe(3);
        expect(width("\u65e5\u672c\u8a9e")).toBe(6);
        expect(width("\ud55c\uae00")).toBe(4);
        expect(width("a\u0301")).toBe(1);
        expect(width("\u{1F600}")).toBe(2);
        expect(width("\uff21\uff22")).toBe(4);
        expect(width("\t")).toBe(0);
        expect(width("a\u65e5b")).toBe(4);
        expect(width("\uff71")).toBe(1);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
