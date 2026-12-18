/**
 * predicate-locking.test.ts - Independent range partition oracle, phantom
 * safety, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./predicate-locking";

interface Input {
    keys: number[];
    range: [number, number];
    inserts: number[];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function finalMeta(frames: VisualFrame[], key: string): unknown {
    return frames.at(-1)?.meta[key];
}

describe("Predicate locking", () => {
    it("blocks exactly the inserts inside the range and applies the rest", () => {
        const [lo, hi] = input.range;
        const blocked = input.inserts.filter((key) => key >= lo && key <= hi);
        const applied = input.inserts.filter((key) => key < lo || key > hi);
        const frames = collect();
        expect(finalMeta(frames, "blocked")).toEqual(blocked);
        expect(finalMeta(frames, "applied")).toEqual(
            applied.filter((key) => !input.keys.includes(key)),
        );
    });

    it("never lets a blocked insert appear in the index", () => {
        const [lo, hi] = input.range;
        const frames = collect();
        const index = finalMeta(frames, "index") as number[];
        for (const key of input.inserts) {
            if (key >= lo && key <= hi && !input.keys.includes(key))
                expect(index).not.toContain(key);
        }
    });

    it("keeps the index equal to the initial keys plus the applied inserts", () => {
        const [lo, hi] = input.range;
        const expected = [
            ...new Set([...input.keys, ...input.inserts.filter((key) => key < lo || key > hi)]),
        ].sort((a, b) => a - b);
        expect(finalMeta(collect(), "index")).toEqual(expected);
    });

    it("marks the lock coverage as exactly the range", () => {
        const [lo, hi] = input.range;
        const last = collect().at(-1)!;
        const candidates = last.meta["candidates"] as number[];
        const locked = last.meta["locked"] as boolean[];
        candidates.forEach((key, index) => expect(locked[index]).toBe(key >= lo && key <= hi));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        const candidates = [...new Set([...input.keys, ...input.inserts])];
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(3 * candidates.length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_line, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
