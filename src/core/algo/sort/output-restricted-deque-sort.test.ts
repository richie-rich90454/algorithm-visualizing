/** output-restricted-deque-sort.test.ts - Independent search oracle, frame shape, termination. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./output-restricted-deque-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(entity.id).toBeTruthy();
            expect(typeof entity.label).toBe("string");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Independent exhaustive search: can an output-restricted deque emit the sorted order? */
function oracleSortable(source: number[]): boolean {
    const n = source.length;
    const target = [...source].sort((a, b) => a - b);
    const seen = new Set<string>();
    const pending: Array<{ i: number; d: number[]; k: number }> = [{ i: 0, d: [], k: 0 }];
    while (pending.length > 0) {
        const state = pending.pop()!;
        if (state.k === n) {
            return true;
        }
        const key = `${state.i}|${state.d.join(",")}|${state.k}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        if (state.i < n) {
            const value = source[state.i] as number;
            pending.push({ ...state, i: state.i + 1, d: [value, ...state.d] });
            pending.push({ ...state, i: state.i + 1, d: [...state.d, value] });
        }
        const need = target[state.k];
        if (state.d[0] === need) {
            pending.push({ ...state, d: state.d.slice(1), k: state.k + 1 });
        }
    }
    return false;
}

/** Replay the reported operation string on an independent machine. */
function replay(source: number[], ops: string): number[] {
    const deque: number[] = [];
    const out: number[] = [];
    let i = 0;
    for (const op of ops.split(" ").filter(Boolean)) {
        if (op === "pushFront") {
            deque.unshift(source[i] as number);
            i += 1;
        } else if (op === "pushBack") {
            deque.push(source[i] as number);
            i += 1;
        } else if (op === "popFront") {
            out.push(deque.shift() as number);
        } else {
            throw new Error(`unknown operation ${op}`);
        }
    }
    expect(i).toBe(source.length);
    expect(deque).toHaveLength(0);
    return out;
}

function permutations(values: number[]): number[][] {
    if (values.length === 0) {
        return [[]];
    }
    const out: number[][] = [];
    values.forEach((value, index) => {
        const rest = values.filter((_, j) => j !== index);
        for (const tail of permutations(rest)) {
            out.push([value, ...tail]);
        }
    });
    return out;
}

describe("Output-Restricted Deque Sort", () => {
    it("produces well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
        expect(frames[frames.length - 1]!.meta.solved).toBe(true);
    });

    it("matches an independent exhaustive search on every permutation up to n = 4", () => {
        for (let n = 0; n <= 4; n += 1) {
            const base = Array.from({ length: n }, (_, i) => i + 1);
            for (const perm of permutations(base)) {
                const frames = collect(perm);
                const last = frames[frames.length - 1]!;
                expect(last.meta.solved).toBe(oracleSortable(perm));
                if (last.meta.solved === true) {
                    expect(replay(perm, String(last.meta.ops))).toEqual(
                        [...perm].sort((a, b) => a - b),
                    );
                } else {
                    expect(last.meta.ops).toBe("");
                }
            }
        }
    });

    it("handles duplicates, an empty input, and a single value", () => {
        const dup = collect([2, 1, 2, 1]);
        expect(dup[dup.length - 1]!.meta.solved).toBe(oracleSortable([2, 1, 2, 1]));

        const empty = collect([]);
        expect(empty[empty.length - 1]!.entities).toHaveLength(0);
        expect(empty[empty.length - 1]!.meta.solved).toBe(true);

        const one = collect([42]);
        expect(one[one.length - 1]!.meta.solved).toBe(true);
        expect(replay([42], String(one[one.length - 1]!.meta.ops))).toEqual([42]);
    });

    it("is deterministic and terminates", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
