/** Stockholm alignment parsing: independent map oracle, padding, interleaving, frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stockholm-alignment-parsing";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle: accumulate rows in a plain object and pad at the end.
function reference(text: string): { sequences: Record<string, string>; annotations: Record<string, string>; length: number } {
    const sequences: Record<string, string> = {};
    const annotations: Record<string, string> = {};
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line.length === 0 || line === "//" || line.startsWith("#") && !line.startsWith("#=GC")) continue;
        if (line.startsWith("#=GC")) {
            const [name = "", ...rest] = line.slice(4).trim().split(/\s+/);
            annotations[name] = rest.join("");
            continue;
        }
        const [name = "", ...rest] = line.split(/\s+/);
        sequences[name] = (sequences[name] ?? "") + rest.join("");
    }
    const length = Math.max(0, ...Object.values(sequences).map((s) => s.length), ...Object.values(annotations).map((s) => s.length));
    for (const key of Object.keys(sequences)) sequences[key] = (sequences[key] ?? "").padEnd(length, "-");
    return { sequences, annotations, length };
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("Stockholm Alignment Parsing", () => {
    it("counts rows and length like the independent oracle", () => {
        const text = String((mod.defaultInput as Record<string, unknown>).stockholm);
        const expected = reference(text);
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(last(frames).meta["length"]).toBe(expected.length);
        expect(last(frames).meta["sequences"]).toBe(2);
        expect(last(frames).meta["rows"]).toBe(3);
    });

    it("pads a short sequence row with gaps", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lastFrame = last(frames);
        const padded = lastFrame.entities.find((e) => e.id === "cell-1-4");
        expect(padded?.label).toBe("-");
    });

    it("concatenates interleaved rows by name", () => {
        const stockholm = ["# STOCKHOLM 1.0", "seq1  AC", "seq2  AC", "seq1  GT", "seq2  GT", "//"].join("\n");
        const frames = [...mod.run({ stockholm })];
        checkFrames(frames);
        const expected = reference(stockholm);
        expect(last(frames).meta["length"]).toBe(expected.length);
        expect(last(frames).meta["sequences"]).toBe(2);
        const row0 = last(frames).entities.filter((e) => e.id.startsWith("cell-0-")).map((e) => e.label).join("");
        expect(row0).toBe("ACGT");
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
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
