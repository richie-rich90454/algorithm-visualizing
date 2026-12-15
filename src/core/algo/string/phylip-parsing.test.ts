/** PHYLIP parsing: independent parser, strict and relaxed names, interleaving, frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./phylip-parsing";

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

// Independent oracle: read the header, take names from the first ten columns,
// then append any leftover rows cyclically.
function reference(text: string): { taxa: number; sites: number; gc: number; valid: boolean } {
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const [countText = "0", siteText = "0"] = (lines[0] ?? "").trim().split(/\s+/);
    const count = Number.parseInt(countText, 10) || 0;
    const sites = Number.parseInt(siteText, 10) || 0;
    const sequences: string[] = [];
    for (let i = 1; i <= count && i < lines.length; i += 1) {
        const line = lines[i] ?? "";
        const name = line.slice(0, 10).trim();
        const rest = line.slice(10).replace(/\s+/g, "");
        const token = line.trim().split(/\s+/);
        sequences.push(name.length > 0 && rest.length > 0 ? rest : (token[1] ?? ""));
    }
    let order = 0;
    for (let i = count + 1; i < lines.length; i += 1) {
        const row = (lines[i] ?? "").replace(/\s+/g, "");
        if (row.length === 0 || count === 0) continue;
        const index = order % count;
        sequences[index] = (sequences[index] ?? "") + row;
        order += 1;
    }
    const valid = sequences.every((s) => s.length === sites);
    let average = 0;
    for (const sequence of sequences) {
        let gc = 0;
        let bases = 0;
        for (const ch of sequence.toUpperCase()) {
            if ("ACGT".includes(ch)) {
                bases += 1;
                if (ch === "G" || ch === "C") gc += 1;
            }
        }
        average += bases === 0 ? 0 : gc / bases;
    }
    return { taxa: count, sites, gc: count === 0 ? 0 : average / count, valid };
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("PHYLIP Parsing", () => {
    it("agrees with the independent parser on the default file", () => {
        const expected = reference(String((mod.defaultInput as Record<string, unknown>).phylip));
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(last(frames).meta["taxa"]).toBe(expected.taxa);
        expect(last(frames).meta["sites"]).toBe(expected.sites);
        expect(last(frames).meta["valid"]).toBe(true);
        expect(last(frames).meta["gc"] as number).toBeCloseTo(0.5, 6);
    });

    it("appends interleaved continuation rows in order", () => {
        const phylip = ["2 4", "A  AC", "B  AC", "GT", "GT"].join("\n");
        const frames = [...mod.run({ phylip })];
        checkFrames(frames);
        const expected = reference(phylip);
        expect(last(frames).meta["interleaved"]).toBe(2);
        expect(last(frames).meta["valid"]).toBe(expected.valid);
        expect(last(frames).meta["gc"] as number).toBeCloseTo(0.5, 6);
    });

    it("reports mismatched site counts without throwing", () => {
        const frames = [...mod.run({ phylip: ["2 5", "A  ACGT", "B  ACGT"].join("\n") })];
        expect(last(frames).meta["valid"]).toBe(false);
        expect(last(frames).meta["mismatched"]).toBe(2);
        expect(() => [...mod.run({ phylip: "" })]).not.toThrow();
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
