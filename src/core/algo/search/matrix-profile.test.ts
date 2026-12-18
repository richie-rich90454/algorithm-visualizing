/**
 * matrix-profile.test.ts – Compares the profile with an independent
 * all-pairs oracle and checks grid shape, line coverage, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./matrix-profile";

interface ProfileInput {
    series: number[];
    window: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(series: number[], window: number, i: number, j: number): number {
    const a = series.slice(i, i + window);
    const b = series.slice(j, j + window);
    const norm = (values: number[]): number[] => {
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        const spread = Math.sqrt(
            values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length,
        );
        return spread === 0 ? values.map(() => 0) : values.map((value) => (value - mean) / spread);
    };
    const za = norm(a);
    const zb = norm(b);
    return Math.hypot(...za.map((value, index) => value - (zb[index] ?? 0)));
}

function oracle({ series, window }: ProfileInput): { profile: number[]; motif: number[] } {
    const k = Math.max(0, series.length - window + 1);
    const exclusion = Math.ceil(window / 2);
    const profile = new Array<number>(k).fill(Number.POSITIVE_INFINITY);
    const partner = new Array<number>(k).fill(-1);
    for (let i = 0; i < k; i += 1) {
        for (let j = 0; j < k; j += 1) {
            if (Math.abs(i - j) < exclusion) continue;
            const d = distance(series, window, i, j);
            if (d < (profile[j] ?? Number.POSITIVE_INFINITY)) {
                profile[j] = d;
                partner[j] = i;
            }
            if (d < (profile[i] ?? Number.POSITIVE_INFINITY)) {
                profile[i] = d;
                partner[i] = j;
            }
        }
    }
    let best = 0;
    for (let index = 1; index < k; index += 1) {
        if (
            (profile[index] ?? Number.POSITIVE_INFINITY) <
            (profile[best] ?? Number.POSITIVE_INFINITY)
        )
            best = index;
    }
    const hasMotif = k > 0 && Number.isFinite(profile[best]);
    return { profile, motif: hasMotif ? [partner[best] ?? -1, best].sort((a, b) => a - b) : [] };
}

function checkFrames(frames: VisualFrame[], series: number, windows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(series + windows);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(series + windows);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(typeof entity.metadata["row"]).toBe("number");
            expect(typeof entity.metadata["col"]).toBe("number");
        }
        expect(frame.edges).toEqual([]);
    });
}

function compare(input: ProfileInput): void {
    const frames = collect(input);
    const k = Math.max(0, input.series.length - input.window + 1);
    checkFrames(frames, input.series.length, k);
    const last = frames[frames.length - 1] as VisualFrame;
    const expected = oracle(input);
    const actual = (last.meta["profile"] as number[]).map((value) =>
        value === -1 ? Number.POSITIVE_INFINITY : value,
    );
    expect(actual.length).toBe(expected.profile.length);
    actual.forEach((value, index) => {
        if (Number.isFinite(value)) expect(value).toBeCloseTo(expected.profile[index] ?? 0, 9);
        else expect(expected.profile[index]).toBe(Number.POSITIVE_INFINITY);
    });
    expect(last.meta["motif"]).toEqual(expected.motif);
}

describe("Matrix Profile", () => {
    it("matches the all-pairs oracle on the default input", () => {
        compare(mod.defaultInput as ProfileInput);
    });

    it("matches the oracle on other series", () => {
        const cases: ProfileInput[] = [
            { series: [5, 5, 5, 5, 5], window: 2 },
            { series: [1, 9, 2, 8, 3, 7, 4, 6], window: 3 },
            { series: [0, 1, 0, 1, 0, 1], window: 2 },
            { series: [4, 4, 4, 4], window: 4 },
            { series: [3, 1, 4, 1, 5], window: 1 },
        ];
        for (const input of cases) compare(input);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
