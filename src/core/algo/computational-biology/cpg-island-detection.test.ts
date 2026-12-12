/**
 * cpg-island-detection.test.ts - Independent sliding-window and island-merging
 * oracle, range invariants, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cpg-island-detection";

interface CpGInput {
    sequence: string;
    window: number;
}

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
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function count(text: string, character: string): number {
    return [...text].filter((current) => current === character).length;
}

function oracle(input: CpGInput): Array<[number, number]> {
    const { sequence, window } = input;
    const qualifies: boolean[] = [];
    for (let start = 0; start + window <= sequence.length; start += 1) {
        const text = sequence.slice(start, start + window);
        const c = count(text, "C");
        const g = count(text, "G");
        const gc = (c + g) / window;
        let observed = 0;
        for (let index = 0; index + 1 < text.length; index += 1) {
            if (text[index] === "C" && text[index + 1] === "G") observed += 1;
        }
        const expected = (c * g) / window;
        const ratio = expected > 0 ? observed / expected : 0;
        qualifies.push(gc >= 0.5 && ratio >= 0.6);
    }
    const ranges: Array<[number, number]> = [];
    let start = -1;
    for (let index = 0; index <= qualifies.length; index += 1) {
        const active = index < qualifies.length && (qualifies[index] as boolean);
        if (active && start < 0) start = index;
        if (!active && start >= 0) {
            ranges.push([start, index - 1 + window - 1]);
            start = -1;
        }
    }
    return ranges;
}

function finalMeta(frames: VisualFrame[], key: string): unknown {
    return frames[frames.length - 1]?.meta[key];
}

describe("CpG Island Detection", () => {
    it("matches an independent windowing and merging oracle", () => {
        const input = mod.defaultInput as CpGInput;
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(input);
        expect(expected.length).toBeGreaterThan(0);
        expect(finalMeta(frames, "islandRanges")).toEqual(expected);
        expect(finalMeta(frames, "islands")).toBe(expected.length);
    });

    it("produces disjoint, ordered ranges inside the sequence", () => {
        const input = mod.defaultInput as CpGInput;
        const frames = collect();
        const ranges = finalMeta(frames, "islandRanges") as Array<[number, number]>;
        for (let index = 0; index < ranges.length; index += 1) {
            const [from, to] = ranges[index] as [number, number];
            expect(from).toBeGreaterThanOrEqual(0);
            expect(to).toBeGreaterThanOrEqual(from + input.window - 1);
            expect(to).toBeLessThan(input.sequence.length);
            if (index > 0) expect(from).toBeGreaterThan((ranges[index - 1] as [number, number])[1]);
        }
    });

    it("never marks an AT-only window", () => {
        const frames = collect({ sequence: "ATATATATATATATATATAT", window: 8 });
        expect(finalMeta(frames, "islands")).toBe(0);
        for (const frame of frames) {
            if (typeof frame.meta["ratio"] === "number") expect(frame.meta["ratio"]).toBe(0);
        }
    });

    it("handles a sequence shorter than the window", () => {
        const frames = collect({ sequence: "ACGT", window: 10 });
        checkFrames(frames, false);
        expect(finalMeta(frames, "islands")).toBe(0);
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
