/** Round-trip property, a hand-checked parse, frame shape, and determinism for CSV. */
import { describe, expect, it } from "vitest";
import mod from "./csv-rfc4180-parser";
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

/** Independent writer: quote a field exactly when RFC 4180 requires it. */
function toCsv(rows: string[][]): string {
    return rows
        .map((row) =>
            row
                .map((field) => (/[",\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field))
                .join(","),
        )
        .join("\r\n");
}

describe("CSV Parser (RFC 4180)", () => {
    it("parses the default input by hand", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["rows"]).toEqual([
            ["name", "age"],
            ["Doe, John", "42"],
            ['Say "hi"', "7"],
        ]);
    });

    const tables: string[][][] = [
        [["a", "b", "c"]],
        [["single"]],
        [
            ["x,y", "z"],
            ["1", "2"],
        ],
        [
            ['he said "no"', "ok"],
            ["line\nbreak", ""],
        ],
        [
            ["a", ""],
            ["", "b"],
        ],
    ];
    for (const rows of tables) {
        it(`round-trips ${JSON.stringify(rows)}`, () => {
            const text = toCsv(rows);
            const frames = [...mod.run({ text })];
            checkFrames(frames, false);
            expect(frames[frames.length - 1]?.meta["rows"]).toEqual(rows);
        });
    }

    it("handles a trailing line break without an extra record", () => {
        const frames = [...mod.run({ text: "a,b\r\nc,d\r\n" })];
        expect(frames[frames.length - 1]?.meta["rows"]).toEqual([
            ["a", "b"],
            ["c", "d"],
        ]);
    });

    it("handles an empty input", () => {
        const frames = [...mod.run({ text: "" })];
        expect(frames[frames.length - 1]?.meta["rows"]).toEqual([]);
    });

    it("keeps a record that consists of one empty quoted field", () => {
        const frames = [...mod.run({ text: '""' })];
        expect(frames[frames.length - 1]?.meta["rows"]).toEqual([[""]]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
