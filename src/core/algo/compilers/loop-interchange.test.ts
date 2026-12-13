/**
 * loop-interchange.test.ts - Independent LRU oracle written with a Map,
 * winner check, edge cases, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-interchange";
import type { VisualFrame } from "@/types";

interface Input {
    rows: number;
    cols: number;
    lineSize: number;
    cacheLines: number;
    order: "ij" | "ji";
}

/** Independent simulation: Map insertion order stands in for the LRU list. */
function misses(order: "ij" | "ji", task: Input): number {
    const cache = new Map<number, true>();
    let total = 0;
    const touch = (line: number): void => {
        if (cache.has(line)) {
            cache.delete(line);
            cache.set(line, true);
            return;
        }
        total += 1;
        if (cache.size >= task.cacheLines) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(line, true);
    };
    if (order === "ij") {
        for (let i = 0; i < task.rows; i += 1)
            for (let j = 0; j < task.cols; j += 1) touch(Math.floor((i * task.cols + j) / task.lineSize));
    } else {
        for (let j = 0; j < task.cols; j += 1)
            for (let i = 0; i < task.rows; i += 1) touch(Math.floor((i * task.cols + j) / task.lineSize));
    }
    return total;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], task: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(task.rows * task.cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

describe("Loop Interchange", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent miss counts for both orders", () => {
        const last = framesOf().at(-1)!;
        const swapped = input.order === "ij" ? "ji" : "ij";
        expect(last.meta["missesOriginal"]).toBe(misses(input.order, input));
        expect(last.meta["missesSwapped"]).toBe(misses(swapped, input));
    });

    it("keeps the order with fewer misses", () => {
        const last = framesOf().at(-1)!;
        const original = misses(input.order, input);
        const swapped = misses(input.order === "ij" ? "ji" : "ij", input);
        const expected = swapped < original ? (input.order === "ij" ? "ji" : "ij") : input.order;
        expect(last.meta["chosen"]).toBe(expected);
    });

    it("improves the default j-outer order by interchanging to i-outer", () => {
        const last = framesOf().at(-1)!;
        expect(input.order).toBe("ji");
        expect(last.meta["chosen"]).toBe("ij");
        expect(Number(last.meta["missesSwapped"])).toBeLessThan(Number(last.meta["missesOriginal"]));
    });

    it("keeps an already contiguous order", () => {
        const task: Input = { rows: 5, cols: 5, lineSize: 3, cacheLines: 2, order: "ij" };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["chosen"]).toBe("ij");
    });

    it("treats a single row as a tie and keeps the original order", () => {
        const task: Input = { rows: 1, cols: 6, lineSize: 2, cacheLines: 2, order: "ji" };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["missesOriginal"]).toBe(last.meta["missesSwapped"]);
        expect(last.meta["chosen"]).toBe("ji");
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(), input);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
