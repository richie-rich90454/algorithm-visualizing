/**
 * k-mer-spectrum.test.ts - Independent sliding-window counting oracle, the
 * spectrum mass invariant, edge cases, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./k-mer-spectrum";

interface Input {
    sequence: string;
    k: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function oracle({ sequence, k }: Input): { counts: Record<string, number>; spectrum: Record<string, number>; windows: number } {
    const counts: Record<string, number> = {};
    let windows = 0;
    for (let i = 0; i + k <= sequence.length; i += 1) {
        const kmer = sequence.slice(i, i + k);
        counts[kmer] = (counts[kmer] ?? 0) + 1;
        windows += 1;
    }
    const spectrum: Record<string, number> = {};
    for (const count of Object.values(counts)) {
        spectrum[count] = (spectrum[count] ?? 0) + 1;
    }
    return { counts, spectrum, windows };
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

describe("k-mer Spectrum", () => {
    it("matches an independent window-counting oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(input);
        const last = frames.at(-1)!;
        expect(last.meta["counts"]).toEqual(expected.counts);
        expect(last.meta["spectrum"]).toEqual(expected.spectrum);
        expect(last.meta["windows"]).toBe(expected.windows);
    });

    it("conserves mass: every window lands in exactly one spectrum bucket", () => {
        const last = collect().at(-1)!;
        const spectrum = last.meta["spectrum"] as Record<string, number>;
        const windows = last.meta["windows"] as number;
        const mass = Object.entries(spectrum).reduce((sum, [count, howMany]) => sum + Number(count) * howMany, 0);
        expect(mass).toBe(windows);
    });

    it("reports the repeat fraction as 1 - distinct / windows", () => {
        const last = collect().at(-1)!;
        const distinct = last.meta["distinct"] as number;
        const windows = last.meta["windows"] as number;
        expect(last.meta["repeatFraction"]).toBeCloseTo(1 - distinct / windows, 5);
    });

    it("handles a sequence shorter than k", () => {
        const frames = collect({ sequence: "AC", k: 3 });
        checkFrames(frames, false);
        const last = frames.at(-1)!;
        expect(last.meta["windows"]).toBe(0);
        expect(last.meta["spectrum"]).toEqual({});
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
