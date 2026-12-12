/**
 * overlap-layout-consensus.test.ts - Independent overlap oracle, coverage and
 * maximality properties, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./overlap-layout-consensus";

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
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function overlap(a: string, b: string): number {
    let length = Math.min(a.length, b.length);
    while (length > 0 && a.slice(a.length - length) !== b.slice(0, length)) length -= 1;
    return length;
}

function finalContigs(frames: VisualFrame[]): string[] {
    return (frames[frames.length - 1]?.meta["contigs"] as string[]) ?? [];
}

describe("Overlap-Layout-Consensus Assembly", () => {
    it("assembles the default reads into the expected contig", () => {
        const frames = collect();
        checkFrames(frames, true);
        expect(finalContigs(frames)).toEqual(["ATTACGGTA"]);
    });

    it("covers every read and leaves no positive overlap between contigs", () => {
        const input = mod.defaultInput as { reads: string[] };
        const frames = collect();
        const contigs = finalContigs(frames);
        for (const read of input.reads) {
            const covering = contigs.filter((contig) => contig.includes(read));
            expect(covering.length).toBeGreaterThanOrEqual(1);
        }
        for (let i = 0; i < contigs.length; i += 1) {
            for (let j = 0; j < contigs.length; j += 1) {
                if (i === j) continue;
                expect(overlap(contigs[i] as string, contigs[j] as string)).toBe(0);
            }
        }
    });

    it("keeps the total length consistent with the overlaps it merged", () => {
        const input = mod.defaultInput as { reads: string[] };
        const frames = collect();
        const contigs = finalContigs(frames);
        const merged = (frames[frames.length - 1]?.meta["merges"] as number) ?? 0;
        const total = contigs.reduce((sum, contig) => sum + contig.length, 0);
        expect(merged).toBe(input.reads.length - contigs.length);
        expect(total).toBeLessThanOrEqual(input.reads.reduce((sum, read) => sum + read.length, 0));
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
