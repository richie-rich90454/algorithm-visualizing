/** CIGAR parsing: independent regex oracle, spans, invalid input, and frame shape. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cigar-parsing";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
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

// Independent oracle: tokenize with a global regex and apply the span table.
function reference(cigar: string): { query: number; reference: number; ops: string[] } {
    let query = 0;
    let referenceSpan = 0;
    const ops: string[] = [];
    for (const match of cigar.matchAll(/(\d+)([MIDNSHP=X])/g)) {
        const length = Number(match[1]);
        const op = match[2] ?? "";
        ops.push(`${length}${op}`);
        if ("M=X".includes(op)) { query += length; referenceSpan += length; }
        else if ("IS".includes(op)) query += length;
        else if ("DN".includes(op)) referenceSpan += length;
    }
    return { query, reference: referenceSpan, ops };
}

describe("CIGAR String Parsing", () => {
    it("agrees with the independent span oracle", () => {
        const inputs = ["10M", "5H10M2I3D5M2S", "1S2I3D4N5=6X", "100M", "3H", "10M5P10M"];
        for (const cigar of inputs) {
            const frames = [...mod.run({ cigar })];
            checkFrames(frames);
            const last = frames[frames.length - 1]!;
            const expected = reference(cigar);
            expect(last.meta["querySpan"]).toBe(expected.query);
            expect(last.meta["referenceSpan"]).toBe(expected.reference);
            expect(last.meta["ops"]).toBe(expected.ops.join(","));
        }
    });

    it("reports an error instead of throwing on a bad operation", () => {
        const frames = [...mod.run({ cigar: "10M5Q" })];
        const last = frames[frames.length - 1]!;
        expect(String(last.meta["error"])).toContain("Unknown operation");
        expect(() => [...mod.run({ cigar: "12" })]).not.toThrow();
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
