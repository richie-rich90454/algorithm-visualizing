/** Brute-force reference, spike behavior, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./hampel-filter";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 === 1
        ? (sorted[mid] as number)
        : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

function reference(
    values: number[],
    window: number,
    sigma: number,
): { filtered: number[]; outliers: number[] } {
    const radius = Math.floor(window / 2);
    const filtered = [...values];
    const outliers: number[] = [];
    for (let i = 0; i < values.length; i += 1) {
        const local = values.slice(
            Math.max(0, i - radius),
            Math.min(values.length - 1, i + radius) + 1,
        );
        const m = median(local);
        const mad = median(local.map((v) => Math.abs(v - m)));
        if (Math.abs((values[i] as number) - m) > sigma * 1.4826 * mad) {
            filtered[i] = m;
            outliers.push(i);
        }
    }
    return { filtered, outliers };
}

function result(values: number[], window = 5, sigma = 3): Record<string, unknown> {
    const frames = collect(mod.run({ values, window, sigma }));
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Hampel Filter", () => {
    it("matches an independent brute-force reference", () => {
        const cases: Array<[number[], number, number]> = [
            [[1, 1.1, 0.9, 1.05, 12, 0.95, 1.02, 0.98, 1.0, 1.03], 5, 3],
            [[5, 5, 5, 100, 5, 5, 5], 3, 2],
            [[1, 2, 3, 4, 5, 6, 7], 5, 1.5],
            [[10, -10, 10, -10, 10], 5, 1],
        ];
        for (const [values, window, sigma] of cases) {
            const expected = reference(values, window, sigma);
            const meta = result(values, window, sigma);
            expect(meta["filtered"]).toEqual(expected.filtered);
            expect(meta["outliers"]).toEqual(expected.outliers);
        }
    });

    it("replaces a lone spike with the local median", () => {
        const meta = result([1, 1, 1, 1, 100, 1, 1, 1, 1], 5, 3);
        expect(meta["outliers"]).toEqual([4]);
        expect((meta["filtered"] as number[])[4]).toBe(1);
    });

    it("keeps a smooth signal untouched", () => {
        const values = [1, 2, 3, 4, 5];
        const meta = result(values, 3, 100);
        expect(meta["outliers"]).toEqual([]);
        expect(meta["filtered"]).toEqual(values);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
