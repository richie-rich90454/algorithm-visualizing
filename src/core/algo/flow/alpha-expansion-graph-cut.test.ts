import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./alpha-expansion-graph-cut";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Task {
    rows: number;
    cols: number;
    labels: number;
    unary: number[][][];
    lambda: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function energyOf(task: Task, labels: number[]): number {
    let total = 0;
    for (let r = 0; r < task.rows; r += 1) {
        for (let c = 0; c < task.cols; c += 1) {
            total += task.unary[r]?.[c]?.[labels[r * task.cols + c] as number] ?? 0;
        }
    }
    for (let r = 0; r < task.rows; r += 1) {
        for (let c = 0; c < task.cols; c += 1) {
            const i = r * task.cols + c;
            if (c + 1 < task.cols && labels[i] !== labels[i + 1]) total += task.lambda;
            if (r + 1 < task.rows && labels[i] !== labels[i + task.cols]) total += task.lambda;
        }
    }
    return total;
}

/** Exhaustive oracle for the best single α-move from a labeling. */
function bestAlphaMove(task: Task, labels: number[], alpha: number): number {
    const n = task.rows * task.cols;
    let best = Infinity;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const candidate = labels.map((old, i) => ((mask >> i) & 1 ? alpha : old));
        best = Math.min(best, energyOf(task, candidate));
    }
    return best;
}

function taskFrom(input: Record<string, unknown>): Task {
    return {
        rows: input.rows as number,
        cols: input.cols as number,
        labels: input.labels as number,
        unary: input.unary as number[][][],
        lambda: input.lambda as number,
    };
}

function parseLabels(frame: VisualFrame): number[] {
    return String(frame.meta.labels)
        .split("")
        .map((c) => Number(c));
}

describe("Alpha-Expansion Graph Cut", () => {
    it("reports a labeling whose energy matches its own labels", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const final = collect(mod.defaultInput).at(-1) as VisualFrame;
        const labels = parseLabels(final);
        expect(labels).toHaveLength(task.rows * task.cols);
        expect(Number(final.meta.energy)).toBe(energyOf(task, labels));
        expect(Number(final.meta.energy)).toBeLessThan(energyOf(task, new Array(labels.length).fill(0)));
    });

    it("ends at a labeling where no single α-move improves", () => {
        const task = taskFrom(mod.defaultInput as Record<string, unknown>);
        const final = collect(mod.defaultInput).at(-1) as VisualFrame;
        const labels = parseLabels(final);
        const energy = energyOf(task, labels);
        for (let alpha = 0; alpha < task.labels; alpha += 1) {
            expect(bestAlphaMove(task, labels, alpha)).toBeGreaterThanOrEqual(energy);
        }
    });

    it("is α-optimal on random small grids", () => {
        let seed = 314159;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const rows = 2;
            const cols = 2 + (rand() % 2);
            const labelCount = 2 + (rand() % 2);
            const unary = Array.from({ length: rows }, () =>
                Array.from({ length: cols }, () =>
                    Array.from({ length: labelCount }, () => rand() % 5),
                ),
            );
            const task: Task = { rows, cols, labels: labelCount, unary, lambda: rand() % 3 };
            const final = collect(task).at(-1) as VisualFrame;
            const labels = parseLabels(final);
            const energy = energyOf(task, labels);
            for (let alpha = 0; alpha < labelCount; alpha += 1) {
                expect(bestAlphaMove(task, labels, alpha)).toBeGreaterThanOrEqual(energy);
            }
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
