/**
 * thin-heap.test.ts – Invariant and oracle tests for the Thin Heap.
 *
 * The oracle is the sorted order of the inserted keys: repeatedly extracting
 * the minimum from a correct heap must reproduce it exactly.
 */

import { describe, expect, it } from "vitest";
import thinHeap from "./thin-heap";

type Op =
    | { op: "insert"; key: number }
    | { op: "extract" }
    | { op: "decrease"; from: number; to: number };

function collect(operations: Op[]) {
    return [...thinHeap.run({ operations })];
}

function extracted(frames: ReturnType<typeof collect>): number[] {
    return frames
        .map((frame) => frame.meta.extracted)
        .filter((value): value is number => typeof value === "number");
}

describe("Thin Heap", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect((thinHeap.defaultInput as { operations: Op[] }).operations);
        expect(frames.length).toBeGreaterThan(0);
        const lines = thinHeap.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        });
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("keeps the rank invariant on every node of every frame", () => {
        const frames = collect((thinHeap.defaultInput as { operations: Op[] }).operations);
        let sawThin = false;
        for (const frame of frames) {
            const ids = new Set<string>();
            for (const entity of frame.entities) {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
                if (entity.id === "empty") continue;
                const meta = entity.metadata as { rank: number; children: number; thin: boolean };
                expect(meta.rank - meta.children === 0 || meta.rank - meta.children === 1).toBe(
                    true,
                );
                expect(meta.thin).toBe(meta.rank === meta.children + 1);
                if (meta.thin) sawThin = true;
            }
        }
        expect(sawThin).toBe(true);
        // The thin-link branch (rank kept instead of incremented) is exercised.
        expect(frames.some((frame) => /Thin parents kept their rank [1-9]/.test(frame.description))).toBe(true);
    });

    it("extracts keys in nondecreasing order", () => {
        const keys = [4, 7, 1, 9, 3, 8];
        const operations: Op[] = [
            ...keys.map((key) => ({ op: "insert" as const, key })),
            ...keys.map(() => ({ op: "extract" as const })),
        ];
        const frames = collect(operations);
        expect(extracted(frames)).toEqual([...keys].sort((a, b) => a - b));
    });

    it("is deterministic and terminates", () => {
        const operations = (thinHeap.defaultInput as { operations: Op[] }).operations;
        expect(JSON.stringify(collect(operations))).toBe(JSON.stringify(collect(operations)));
        const frames = collect(operations);
        expect(frames[frames.length - 1]?.codeLineNumber).toBe(
            (thinHeap.pseudocode?.length ?? 0) - 1,
        );
    });
});
