/**
 * multiple-imputation.test.ts - Rubin's rules and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./multiple-imputation";
import type { VisualFrame } from "@/types";

interface Input {
    values: Array<number | null>;
    imputations: number;
    seed: number;
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function variance(values: number[]): number {
    const m = mean(values);
    return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
}

function checkFrames(frames: VisualFrame[], rows: number, imputations: number): void {
    expect(frames.length).toBe(2 * imputations + 7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        const columns = 1 + Number(frame.meta["completedThrough"] ?? 0);
        expect(frame.entities.length).toBe(rows * columns);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Multiple imputation", () => {
    const input = mod.defaultInput as Input;

    it("pools the per-imputation estimates with Rubin's rules", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.values.length, input.imputations);
        const meta = frames[frames.length - 1]?.meta;
        const completed = meta?.["completed"] as number[][];
        expect(completed.length).toBe(input.imputations);

        const n = input.values.length;
        const q = completed.map((row) => mean(row));
        const u = completed.map((row) => variance(row) / n);
        (meta?.["q"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(q[i] ?? 0, 12));
        (meta?.["u"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(u[i] ?? 0, 12));

        const qbar = mean(q);
        const ubar = mean(u);
        const between = variance(q);
        const total = ubar + (1 + 1 / input.imputations) * between;
        expect(meta?.["qbar"] as number).toBeCloseTo(qbar, 12);
        expect(meta?.["ubar"] as number).toBeCloseTo(ubar, 12);
        expect(meta?.["between"] as number).toBeCloseTo(between, 12);
        expect(meta?.["total"] as number).toBeCloseTo(total, 12);
        expect(meta?.["se"] as number).toBeCloseTo(Math.sqrt(total), 12);
        expect(meta?.["ciLow"] as number).toBeCloseTo(qbar - 1.959964 * Math.sqrt(total), 10);
        expect(meta?.["ciHigh"] as number).toBeCloseTo(qbar + 1.959964 * Math.sqrt(total), 10);
        expect(meta?.["total"] as number).toBeGreaterThanOrEqual(ubar - 1e-12);
    });

    it("never changes an observed entry", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const completed = meta?.["completed"] as number[][];
        input.values.forEach((value, row) => {
            if (value === null) return;
            for (const filled of completed) expect(filled[row]).toBe(value);
        });
    });

    it("collapses to the ordinary standard error when nothing is missing", () => {
        const complete = [10, 12, 13, 15, 18, 20];
        const frames = [...mod.run({ values: complete, imputations: 4, seed: 1 })];
        const meta = frames[frames.length - 1]?.meta;
        const sd = Math.sqrt(variance(complete));
        expect(meta?.["between"] as number).toBeCloseTo(0, 12);
        expect(meta?.["total"] as number).toBeCloseTo((sd * sd) / complete.length, 12);
        expect(meta?.["se"] as number).toBeCloseTo(sd / Math.sqrt(complete.length), 12);
        expect(meta?.["ciLow"] as number).toBeCloseTo(
            mean(complete) - (1.959964 * sd) / Math.sqrt(complete.length),
            10,
        );
    });

    it("is deterministic and seed-sensitive", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        const other = [...mod.run({ ...input, seed: 7 })].at(-1)?.meta;
        expect(first?.["completed"]).toEqual(second?.["completed"]);
        expect(first?.["completed"]).not.toEqual(other?.["completed"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
