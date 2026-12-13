/**
 * arborescence-packing.test.ts - Compares the exact packing with Edmonds'
 * partition min-max formula, an independent oracle.
 */

import { describe, expect, it } from "vitest";
import arborescencePacking from "./arborescence-packing";

interface Task {
    vertices: string[];
    edges: Array<[string, string]>;
    root: string;
}

const collect = () => [...arborescencePacking.run(arborescencePacking.defaultInput)];

/** All set partitions of a list. */
function partitions(items: string[]): string[][][] {
    if (items.length === 0) {
        return [[]];
    }
    const [first, ...rest] = items;
    const result: string[][][] = [];
    for (const partition of partitions(rest)) {
        result.push([[first as string], ...partition.map((part) => [...part])]);
        for (let index = 0; index < partition.length; index += 1) {
            const copy = partition.map((part) => [...part]);
            copy[index]?.push(first as string);
            result.push(copy);
        }
    }
    return result;
}

/** Edmonds' theorem: min over partitions of floor(entering arcs / parts). */
function oracle(task: Task): number {
    const nonRoot = task.vertices.filter((vertex) => vertex !== task.root);
    let best = Infinity;
    for (const partition of partitions(nonRoot)) {
        if (partition.length === 0) {
            continue;
        }
        let entering = 0;
        for (const part of partition) {
            const side = new Set(part);
            for (const [u, v] of task.edges) {
                if (side.has(v) && !side.has(u)) {
                    entering += 1;
                }
            }
        }
        best = Math.min(best, Math.floor(entering / partition.length));
    }
    return best === Infinity ? 0 : best;
}

describe("ArborescencePacking", () => {
    it("emits well-formed, sequential frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(arborescencePacking.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(
                arborescencePacking.pseudocode?.length ?? 0,
            );
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("matches Edmonds' partition min-max formula", () => {
        const task = arborescencePacking.defaultInput as Task;
        const frames = collect();
        const final = frames[frames.length - 1];
        expect(final?.meta.best).toBe(oracle(task));
        expect(final?.meta.best).toBe(2);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
