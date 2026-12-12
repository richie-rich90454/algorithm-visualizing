/**
 * sequence-logo.test.ts - Independent entropy and information oracle, edge
 * cases (conserved and uniform columns), frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sequence-logo";

const BASES = ["A", "C", "G", "T"];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function oracle(alignment: string[]): {
    information: number[];
    entropy: number[];
    consensus: string;
} {
    const length = Math.min(...alignment.map((row) => row.length));
    const information: number[] = [];
    const entropy: number[] = [];
    let consensus = "";
    for (let column = 0; column < length; column += 1) {
        const counts = BASES.map((base) => alignment.filter((row) => row[column] === base).length);
        const total = counts.reduce((sum, value) => sum + value, 0);
        let h = 0;
        counts.forEach((count) => {
            if (count > 0) {
                const p = count / total;
                h -= p * Math.log2(p);
            }
        });
        entropy.push(h);
        information.push(2 - h);
        let best = 0;
        for (let index = 1; index < BASES.length; index += 1) {
            if ((counts[index] as number) > (counts[best] as number)) best = index;
        }
        consensus += BASES[best];
    }
    return { information, entropy, consensus };
}

function finalMeta(frames: VisualFrame[], key: string): unknown {
    return frames[frames.length - 1]?.meta[key];
}

describe("Sequence Logo", () => {
    it("matches an independent information-content oracle", () => {
        const input = mod.defaultInput as { alignment: string[] };
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(input.alignment);
        const information = finalMeta(frames, "information") as number[];
        expect(information.length).toBe(expected.information.length);
        information.forEach((value, index) => {
            expect(value).toBeCloseTo(expected.information[index] as number, 5);
        });
        expect(finalMeta(frames, "consensus")).toBe(expected.consensus);
    });

    it("gives 2 bits to conserved columns and 0 bits to a uniform column", () => {
        const conserved = collect({ alignment: ["ACGT", "ACGT", "ACGT"] });
        expect(finalMeta(conserved, "information")).toEqual([2, 2, 2, 2]);
        const uniform = collect({ alignment: ["A", "C", "G", "T"] });
        expect((finalMeta(uniform, "information") as number[])[0]).toBeCloseTo(0, 10);
    });

    it("keeps every column's information between 0 and 2 bits", () => {
        for (const frame of collect()) {
            const information = frame.meta["information"] as number[];
            information.forEach((value) => {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(2 + 1e-9);
            });
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect());
        const second = JSON.stringify(collect());
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
