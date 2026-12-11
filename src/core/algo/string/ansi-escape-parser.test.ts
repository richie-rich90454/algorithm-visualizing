/** Escape stripping, frame shape, termination, and determinism for ANSI parsing. */
import { describe, expect, it } from "vitest";
import mod from "./ansi-escape-parser";
import type { VisualFrame } from "@/types";

/** Independent oracle: remove every complete or partial CSI sequence. */
function strip(text: string): string {
    return text.replace(/\u001b\[[0-9;]*[A-Za-z]?/g, "");
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(input: unknown): VisualFrame["meta"] {
    const list = frames(input);
    return list[list.length - 1]?.meta ?? {};
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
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

describe("ANSI Escape Sequence Parser", () => {
    const cases = [
        "\u001b[31mred\u001b[0m",
        "plain text",
        "\u001b[1;4;32mgo\u001b[0m",
        "\u001b[2K erase",
        "\u001b[31",
        "a\u001b[0mb",
    ];

    for (const text of cases) {
        it(`strips controls from ${JSON.stringify(text)} like the oracle`, () => {
            const list = frames({ text });
            checkShape(list, text === (mod.defaultInput as { text: string }).text);
            const meta = list[list.length - 1]?.meta;
            expect(meta?.["plain"]).toBe(strip(text));
            const segments = meta?.["segments"] as Array<{ text: string }>;
            expect(segments.map((segment) => segment.text).join("")).toBe(strip(text));
        });
    }

    it("applies SGR attributes to the following segment", () => {
        const meta = finalMeta({ text: "\u001b[1;31mHi\u001b[0m" });
        const segments = meta["segments"] as Array<{ text: string; fg: string; bold: boolean }>;
        expect(segments).toHaveLength(1);
        expect(segments[0]?.text).toBe("Hi");
        expect(segments[0]?.fg).toBe("red");
        expect(segments[0]?.bold).toBe(true);
    });

    it("resets the style at SGR 0", () => {
        const meta = finalMeta({ text: "\u001b[31mred\u001b[0mplain" });
        const segments = meta["segments"] as Array<{ text: string; fg: string }>;
        expect(segments.map((segment) => segment.text)).toEqual(["red", "plain"]);
        expect(segments[1]?.fg).toBe("default");
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
