/** VCF parsing: independent tab oracle, INFO maps, edge cases, and frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./vcf-parsing";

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

// Independent oracle: plain line splitting with no shared helpers.
function reference(text: string): { records: number; variants: number; infoKeys: string[] } {
    const data = text.split(/\r?\n/).filter((line) => line.length > 0 && !line.startsWith("#"));
    const infoKeys = new Set<string>();
    let variants = 0;
    for (const line of data) {
        const fields = line.split("\t");
        variants += (fields[4] ?? "").split(",").filter((a) => a.length > 0).length;
        for (const part of (fields[7] ?? "").split(";")) if (part.length > 0) infoKeys.add(part.split("=")[0] ?? part);
    }
    return { records: data.length, variants, infoKeys: [...infoKeys] };
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("VCF Parsing", () => {
    it("counts records and alleles like the independent oracle", () => {
        const text = String((mod.defaultInput as Record<string, unknown>).vcf);
        const expected = reference(text);
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(last(frames).meta["records"]).toBe(expected.records);
        expect(last(frames).meta["variants"]).toBe(expected.variants);
    });

    it("parses INFO pairs and allele classes", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const infoFrame = frames.find((f) => f.meta["infoKeys"] === "DP,AF")!;
        expect(infoFrame).toBeDefined();
        const classFrame = frames.find((f) => f.meta["classes"] === "deletion")!;
        expect(classFrame).toBeDefined();
        expect(last(frames).meta["classes"]).toBe("SNP,deletion,insertion");
    });

    it("handles empty, header-only, and malformed input without throwing", () => {
        for (const vcf of ["", "#CHROM\tPOS\n", "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\nchr1\t100", "bad line with no tabs"]) {
            const frames = [...mod.run({ vcf })];
            checkFrames(frames);
        }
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
