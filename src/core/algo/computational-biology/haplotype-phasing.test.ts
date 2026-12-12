/**
 * haplotype-phasing.test.ts - Brute-force minimum-conflict oracle, complement
 * property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./haplotype-phasing";

interface PhasingInput {
    sites: string[];
    reads: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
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

function constraints(reads: string[], sites: number): Array<[number, number, number]> {
    const edges: Array<[number, number, number]> = [];
    for (const read of reads) {
        const covered: number[] = [];
        for (let index = 0; index < Math.min(read.length, sites); index += 1) {
            const allele = read[index];
            if (allele === "0" || allele === "1") covered.push(index);
        }
        for (let k = 0; k + 1 < covered.length; k += 1) {
            const i = covered[k] as number;
            const j = covered[k + 1] as number;
            edges.push([i, j, Number(read[i]) ^ Number(read[j])]);
        }
    }
    return edges;
}

/** Minimum violated constraints over every one of the 2^s phase assignments. */
function bruteForceOptimum(reads: string[], sites: number): number {
    const edges = constraints(reads, sites);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << sites; mask += 1) {
        let violated = 0;
        for (const [i, j, d] of edges) {
            if ((((mask >> i) & 1) ^ ((mask >> j) & 1)) !== d) violated += 1;
        }
        if (violated < best) best = violated;
    }
    return best;
}

function finalMeta(frames: VisualFrame[], key: string): unknown {
    return frames[frames.length - 1]?.meta[key];
}

describe("Haplotype Phasing", () => {
    it("has no conflicts when the reads are noise-free", () => {
        const input = mod.defaultInput as PhasingInput;
        const cleanReads = input.reads.slice(0, -1);
        const frames = collect({ sites: input.sites, reads: cleanReads });
        checkFrames(frames, false);
        expect(finalMeta(frames, "conflicts")).toBe(0);
        expect(bruteForceOptimum(cleanReads, input.sites.length)).toBe(0);
    });

    it("never reports fewer conflicts than the brute-force optimum", () => {
        const input = mod.defaultInput as PhasingInput;
        const frames = collect();
        checkFrames(frames, true);
        const reported = finalMeta(frames, "conflicts") as number;
        const optimum = bruteForceOptimum(input.reads, input.sites.length);
        expect(reported).toBeGreaterThanOrEqual(optimum);
        expect(reported).toBe(1);
    });

    it("reports complementary haplotypes", () => {
        const frames = collect();
        const a = finalMeta(frames, "haplotypeA") as string;
        const b = finalMeta(frames, "haplotypeB") as string;
        expect(a.length).toBe(b.length);
        for (let index = 0; index < a.length; index += 1) {
            expect(a[index] === "0" ? "1" : "0").toBe(b[index]);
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
