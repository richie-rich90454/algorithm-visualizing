/** Independent FASTQ parser oracle, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./fastq-parsing";
import type { VisualFrame } from "@/types";

interface Parsed {
    header: string;
    sequence: string;
    quality: string;
    valid: boolean;
    gc: number;
}

function oracle(text: string): Parsed[] {
    const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
    const records: Parsed[] = [];
    for (let i = 0; i < lines.length; ) {
        if (!(lines[i] as string).startsWith("@")) {
            i += 1;
            continue;
        }
        const header = (lines[i] as string).slice(1);
        const sequence = lines[i + 1] ?? "";
        const separator = lines[i + 2] ?? "";
        const quality = lines[i + 3] ?? "";
        const gcBases = [...sequence.toUpperCase()].filter((base) => base === "G" || base === "C").length;
        records.push({
            header,
            sequence,
            quality,
            valid: separator.startsWith("+") && quality.length === sequence.length,
            gc: sequence.length === 0 ? 0 : gcBases / sequence.length,
        });
        i += 4;
    }
    return records;
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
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

describe("FASTQ Parsing", () => {
    const cases: Array<[string, string]> = [
        [
            "default",
            ["@read1", "ACGTACGT", "+", "IIIIIIII", "@read2", "GGGCCC", "+", "!!!!!!"].join("\n"),
        ],
        [
            "bad quality",
            ["@read1", "ACGT", "+", "III", "@read2", "GG", "+read2", "!!"].join("\n"),
        ],
        ["single", ["@solo", "ATGC", "+", "IIII"].join("\n")],
        ["empty", ""],
    ];

    for (const [name, text] of cases) {
        it(`parses the ${name} input`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, name === "default");
            const final = frames[frames.length - 1] as VisualFrame;
            const expected = oracle(text);
            const actual = final.meta["records"] as unknown as Parsed[];
            expect(actual.length).toBe(expected.length);
            actual.forEach((record, index) => {
                expect(record.header).toBe(expected[index]?.header);
                expect(record.sequence).toBe(expected[index]?.sequence);
                expect(record.quality).toBe(expected[index]?.quality);
                expect(record.valid).toBe(expected[index]?.valid);
                expect(record.gc).toBeCloseTo(expected[index]?.gc ?? 0, 12);
            });
            expect(final.meta["count"]).toBe(expected.length);
            expect(final.meta["validCount"]).toBe(expected.filter((record) => record.valid).length);
        });
    }

    it("rejects a record whose quality is too short", () => {
        const frames = [...mod.run({ text: ["@r", "ACGT", "+", "II"].join("\n") })];
        const record = (frames[frames.length - 1] as VisualFrame).meta["records"] as unknown as Parsed[];
        expect(record[0]?.valid).toBe(false);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
