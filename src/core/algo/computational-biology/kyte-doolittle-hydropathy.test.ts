/**
 * kyte-doolittle-hydropathy.test.ts - Independent prefix-sum oracle, range
 * invariants, constant-sequence identity, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kyte-doolittle-hydropathy";

const TABLE: Record<string, number> = {
    A: 1.8,
    R: -4.5,
    N: -3.5,
    D: -3.5,
    C: 2.5,
    Q: -3.5,
    E: -3.5,
    G: -0.4,
    H: -3.2,
    I: 4.5,
    L: 3.8,
    K: -3.9,
    M: 1.9,
    F: 2.8,
    P: -1.6,
    S: -0.8,
    T: -0.7,
    W: -0.9,
    Y: -1.3,
    V: 4.2,
};

interface Input {
    sequence: string;
    window: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent profile from prefix sums, then independent segment grouping. */
function oracle({ sequence, window }: Input): {
    profile: number[];
    segments: Array<[number, number]>;
} {
    const values = [...sequence].map((residue) => TABLE[residue] ?? 0);
    const prefix = [0];
    for (const value of values) prefix.push((prefix[prefix.length - 1] as number) + value);
    const half = Math.floor(window / 2);
    const profile = new Array<number>(values.length).fill(0);
    for (let start = 0; start + window <= values.length; start += 1) {
        profile[start + half] =
            ((prefix[start + window] as number) - (prefix[start] as number)) / window;
    }
    const lastCenter = values.length - window + half;
    const segments: Array<[number, number]> = [];
    let open = -1;
    for (let index = 0; index <= values.length; index += 1) {
        const above =
            index < values.length &&
            index >= half &&
            index <= lastCenter &&
            (profile[index] as number) > 1.6;
        if (above && open < 0) open = index;
        if (!above && open >= 0) {
            segments.push([open, index - 1]);
            open = -1;
        }
    }
    return { profile, segments };
}

function checkFrames(frames: VisualFrame[], residues: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(residues);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(entity.state).not.toBe("error");
        }
    });
}

describe("Kyte-Doolittle Hydropathy", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent prefix-sum profile and segments", () => {
        const frames = collect(input);
        checkFrames(frames, input.sequence.length);
        const last = frames[frames.length - 1]!;
        const expected = oracle(input);
        const profile = last.meta["profile"] as number[];
        expected.profile.forEach((value, index) => {
            expect(profile[index]).toBeCloseTo(value, 4);
        });
        expect(last.meta["segments"]).toEqual(
            expected.segments.map(([start, end]) => `${start}-${end}`),
        );
    });

    it("keeps every average inside the range of the residue values", () => {
        const frames = collect(input);
        const values = Object.values(TABLE);
        const lower = Math.min(...values);
        const upper = Math.max(...values);
        const profile = frames[frames.length - 1]!.meta["profile"] as number[];
        input.sequence.split("").forEach((_residue, index) => {
            expect(profile[index]).toBeGreaterThanOrEqual(lower - 1e-9);
            expect(profile[index]).toBeLessThanOrEqual(upper + 1e-9);
        });
    });

    it("covers the last valid center for an even window", () => {
        const sequence = "LLLLLLLL";
        const window = 6;
        const last = collect({ sequence, window }).at(-1)!;
        // Windows start at 0, 1, 2 and store at centers 3, 4, 5; all averages are 3.8.
        expect(last.meta["segments"]).toEqual([
            `${window / 2}-${sequence.length - window + window / 2}`,
        ]);
        expect(last.meta["maxAverage"]).toBeCloseTo(3.8, 9);
    });

    it("returns a constant profile for a constant sequence", () => {
        const sequence = "LLLLLLLLLLLL";
        const last = collect({ sequence, window: 5 }).at(-1)!;
        const profile = last.meta["profile"] as number[];
        for (let index = 2; index + 2 < sequence.length; index += 1) {
            expect(profile[index]).toBeCloseTo(3.8, 9);
            expect(profile[index]).toBeCloseTo(profile[2]!, 9);
        }
        expect(last.meta["segments"]).toEqual([`2-${sequence.length - 3}`]);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(input).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
