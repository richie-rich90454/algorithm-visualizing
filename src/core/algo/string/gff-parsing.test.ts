/** GFF3 parsing: independent attribute oracle, validation, edge cases, frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gff-parsing";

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
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

// Independent oracle: count tab columns and collect attribute keys.
function reference(text: string): {
    features: number;
    keys: string[];
    span: number;
    invalid: number;
} {
    const keys = new Set<string>();
    let features = 0;
    let span = 0;
    let invalid = 0;
    for (const line of text.split(/\r?\n/)) {
        if (line.trim().length === 0 || line.startsWith("#")) continue;
        const fields = line.split("\t");
        features += 1;
        const start = Number(fields[3]);
        const end = Number(fields[4]);
        span += Math.max(0, end - start + 1);
        for (const part of (fields[8] ?? "").split(";")) {
            const key = part.split("=")[0]?.trim();
            if (key) keys.add(key);
        }
        if (fields.length < 9 || !(start <= end)) invalid += 1;
    }
    return { features, keys: [...keys], span, invalid };
}

function last(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1]!;
}

describe("GFF3 Parsing", () => {
    it("agrees with the independent column oracle", () => {
        const text = String((mod.defaultInput as Record<string, unknown>).gff);
        const expected = reference(text);
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(last(frames).meta["features"]).toBe(expected.features);
        expect(last(frames).meta["span"]).toBe(expected.span);
        expect(last(frames).meta["invalid"]).toBe(expected.invalid);
        expect(String(last(frames).meta["attributeKeys"]).split(",").sort()).toEqual(
            expected.keys.sort(),
        );
    });

    it("flags a malformed feature instead of throwing", () => {
        const frames = [
            ...mod.run({ gff: ["chr1\tdemo\tgene\t500\t100\t.\t+\t.\tID=x"].join("\n") }),
        ];
        checkFrames(frames);
        expect(last(frames).meta["invalid"]).toBe(1);
        const short = [...mod.run({ gff: "chr1\tdemo" })];
        expect(() => short).not.toThrow();
        expect(short[short.length - 1]?.meta["span"]).toBe(0);
    });

    it("keeps multi-valued attributes", () => {
        const frames = [...mod.run({ gff: "chr1\tdemo\tgene\t1\t2\t.\t+\t.\tID=a;Alias=x,y" })];
        expect(frames.some((f) => f.meta["multi"] === 1)).toBe(true);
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
