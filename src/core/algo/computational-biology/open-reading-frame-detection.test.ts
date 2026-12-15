/**
 * open-reading-frame-detection.test.ts - Independent indexOf-based ORF
 * oracle, structural invariants, edge cases, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./open-reading-frame-detection";

interface Input {
    sequence: string;
    minLength: number;
}

const STOP = new Set(["TAA", "TAG", "TGA"]);

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: codon-array scan instead of index arithmetic. */
function oracle({ sequence, minLength }: Input): number[][] {
    const orfs: number[][] = [];
    for (let frame = 0; frame < 3; frame += 1) {
        const reading = sequence.slice(frame);
        const codons: string[] = [];
        for (let at = 0; at + 3 <= reading.length; at += 3) codons.push(reading.slice(at, at + 3));
        let position = 0;
        for (;;) {
            const startCodon = codons.indexOf("ATG", position);
            if (startCodon < 0) break;
            let stopCodon = startCodon + 1;
            while (stopCodon < codons.length && !STOP.has(codons[stopCodon] as string)) stopCodon += 1;
            const hasStop = stopCodon < codons.length;
            const endCodon = hasStop ? stopCodon : codons.length;
            if ((endCodon - startCodon) * 3 >= minLength) {
                orfs.push([frame, frame + startCodon * 3, frame + endCodon * 3]);
            }
            position = hasStop ? stopCodon + 1 : codons.length;
        }
    }
    return orfs;
}

function checkFrames(frames: VisualFrame[], sequence: string): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities).toHaveLength(sequence.length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Open Reading Frame Detection", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent string-search oracle", () => {
        const frames = collect();
        checkFrames(frames, input.sequence);
        expect(frames.at(-1)!.meta["orfSpans"]).toEqual(oracle(input));
    });

    it("reports only valid ORFs", () => {
        const last = collect().at(-1)!;
        const spans = last.meta["orfSpans"] as number[][];
        const stops = last.meta["orfStops"] as string[];
        expect(spans.length).toBeGreaterThan(0);
        spans.forEach(([frame, start, end], index) => {
            expect((start as number) % 3).toBe(frame);
            expect((end as number) - (start as number)).toBeGreaterThanOrEqual(input.minLength);
            expect(((end as number) - (start as number)) % 3).toBe(0);
            expect(input.sequence.slice(start as number, (start as number) + 3)).toBe("ATG");
            const stop = stops[index] as string;
            if (stop === "end") {
                expect(end as number).toBeLessThanOrEqual(input.sequence.length);
                expect((end as number) + 3).toBeGreaterThan(input.sequence.length);
            } else {
                expect(STOP.has(stop)).toBe(true);
                expect(input.sequence.slice(end as number, (end as number) + 3)).toBe(stop);
            }
        });
    });

    it("handles a sequence with no start codon and an ORF that runs to the end", () => {
        const none = collect({ sequence: "CCCCCCCCCCCC", minLength: 3 }).at(-1)!;
        expect(none.meta["orfSpans"]).toEqual([]);

        const tail = { sequence: "CCCATGAAACCC", minLength: 6 };
        const tailLast = collect(tail).at(-1)!;
        expect(tailLast.meta["orfSpans"]).toEqual(oracle(tail));
        const stops = tailLast.meta["orfStops"] as string[];
        expect(stops).toEqual(["end"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.sequence);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
