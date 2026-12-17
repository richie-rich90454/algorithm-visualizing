/**
 * non-adaptive-group-testing.test.ts – Brute-force consistency oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./non-adaptive-group-testing";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

interface Extracted {
    design: boolean[][];
    outcomes: boolean[];
    items: number;
}

function extract(frames: VisualFrame[]): Extracted {
    const last = frames[frames.length - 1] as VisualFrame;
    const items = Number(last.meta.items);
    const tests = Number(last.meta.tests);
    const design: boolean[][] = Array.from({ length: tests }, () =>
        Array.from({ length: items }, () => false),
    );
    const outcomes: boolean[] = Array.from({ length: tests }, () => false);
    for (const entity of last.entities) {
        const test = Number(entity.metadata.test);
        const item = Number(entity.metadata.item);
        if (item === items) outcomes[test] = entity.metadata.outcome === true;
        else design[test]![item] = entity.metadata.inside === true;
    }
    return { design, outcomes, items };
}

function consistentSets(
    design: boolean[][],
    outcomes: boolean[],
    items: number,
    bound: number,
): number[][] {
    const result: number[][] = [];
    for (let mask = 0; mask < 1 << items; mask += 1) {
        let count = 0;
        for (let i = 0; i < items; i += 1) if ((mask & (1 << i)) !== 0) count += 1;
        if (count > bound) continue;
        const set: number[] = [];
        for (let i = 0; i < items; i += 1) if ((mask & (1 << i)) !== 0) set.push(i);
        const ok = design.every(
            (row, test) =>
                row.some((inside, item) => inside && set.includes(item)) === outcomes[test],
        );
        if (ok) result.push(set);
    }
    return result;
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Non-Adaptive Group Testing", () => {
    it("recovers the unique explanation on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const { design, outcomes, items } = extract(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.success).toBe(true);
        const solutions = consistentSets(design, outcomes, items, 2);
        expect(solutions.length).toBe(1);
        const picked =
            String(last.meta.picked) === "" ? [] : String(last.meta.picked).split(",").map(Number);
        expect([...picked].sort((a, b) => a - b)).toEqual(solutions[0]);
    });

    it("always returns a consistent explanation", () => {
        let seed = 987654;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const items = 3 + (next() % 6);
            const d = 1 + (next() % 3);
            const pool = Array.from({ length: items }, (_, i) => i);
            const defectives: number[] = [];
            while (defectives.length < d && pool.length > 0) {
                defectives.push(pool.splice(next() % pool.length, 1)[0] as number);
            }
            const frames = collect({ items, defectives, tests: 10 + (next() % 10), seed: next() });
            checkFrames(frames);
            const { design, outcomes } = extract(frames);
            const bound = defectives.length;
            const truth = [...defectives].sort((a, b) => a - b);
            expect(consistentSets(design, outcomes, items, bound)).toContainEqual(truth);
            const last = frames[frames.length - 1] as VisualFrame;
            const picked =
                last.meta.picked === "" ? [] : String(last.meta.picked).split(",").map(Number);
            const pickedSorted = [...picked].sort((a, b) => a - b);
            if (last.meta.success === true) {
                expect(consistentSets(design, outcomes, items, bound)).toContainEqual(pickedSorted);
            }
            const unique = consistentSets(design, outcomes, items, bound);
            if (unique.length === 1 && last.meta.success === true) {
                expect(pickedSorted).toEqual(unique[0]);
            }
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});
