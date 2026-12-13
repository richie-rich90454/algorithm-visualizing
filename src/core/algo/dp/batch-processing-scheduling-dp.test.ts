/**
 * batch-processing-scheduling-dp.test.ts - Exhaustive batch partition oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./batch-processing-scheduling-dp";

interface BatchInput {
    jobs: number[];
    setup: number;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Total completion time of one contiguous partition, computed directly. */
function costOf(input: BatchInput, boundaries: number[]): number {
    const { jobs, setup } = input;
    let time = 0;
    let total = 0;
    let start = 0;
    for (const end of [...boundaries, jobs.length]) {
        let work = 0;
        for (let k = start; k < end; k += 1) work += jobs[k] ?? 0;
        time += setup + work;
        total += time * (end - start);
        start = end;
    }
    return total;
}

/** Enumerate every way to cut the job sequence into contiguous batches. */
function oracle(input: BatchInput): number {
    const n = input.jobs.length;
    let best = Number.POSITIVE_INFINITY;
    const cuts = n - 1;
    for (let mask = 0; mask < 1 << cuts; mask += 1) {
        const boundaries: number[] = [];
        for (let bit = 0; bit < cuts; bit += 1) {
            if ((mask & (1 << bit)) !== 0) boundaries.push(bit + 1);
        }
        best = Math.min(best, costOf(input, boundaries));
    }
    return best;
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(1);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeDefined();
        const line = frame.codeLineNumber ?? -1;
        expect(Number.isInteger(line)).toBe(true);
        expect(line).toBeGreaterThanOrEqual(0);
        expect(line).toBeLessThan(pc.length);
        used.add(line);
    });
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const CASES: BatchInput[] = [
    mod.defaultInput as BatchInput,
    { jobs: [5], setup: 3 },
    { jobs: [1, 2, 3, 4, 5], setup: 0 },
    { jobs: [4, 4, 4], setup: 5 },
    { jobs: [2, 7, 1, 8, 2, 8], setup: 1 },
];

describe("BatchProcessingSchedulingDP", () => {
    it("matches the exhaustive partition oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            const last = fs[fs.length - 1]!;
            expect(last.meta["answer"]).toBe(oracle(input));
        }
    });

    it("reports batches whose direct cost equals the optimum", () => {
        for (const input of CASES) {
            const fs = frames(input);
            const last = fs[fs.length - 1]!;
            const labels = last.meta["batches"] as string[];
            const boundaries = labels.slice(0, -1).map((label) => Number(label.split("-")[1]));
            expect(costOf(input, boundaries)).toBe(last.meta["answer"]);
        }
    });

    it("is deterministic and terminates", () => {
        expect(frames()).toEqual(frames());
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
