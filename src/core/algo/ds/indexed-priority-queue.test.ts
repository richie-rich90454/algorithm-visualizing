/**
 * indexed-priority-queue.test.ts – Invariants and an independent model for the
 * indexed priority queue.
 */

import { describe, expect, it } from "vitest";
import indexedPriorityQueue from "./indexed-priority-queue";
import type { VisualFrame } from "@/types";

function collect(input: unknown = indexedPriorityQueue.defaultInput): VisualFrame[] {
    return [...indexedPriorityQueue.run(input)];
}

function heapOf(frame: VisualFrame): Array<{ key: string; priority: number }> {
    return frame.entities
        .filter((entity) => entity.type === "cell" && entity.metadata.row === 0)
        .sort((a, b) => Number(a.metadata.col) - Number(b.metadata.col))
        .map((entity) => {
            const [key = "", priority = ""] = entity.label.split(":");
            return { key, priority: Number(priority) };
        });
}

function positionsOf(frame: VisualFrame): Map<string, number> {
    const map = new Map<string, number>();
    for (const entity of frame.entities) {
        if (entity.type === "cell" && entity.metadata.row === 1) {
            const [key = "", index = ""] = entity.label.split("→");
            map.set(key, Number(index));
        }
    }
    return map;
}

function oracle(input: unknown): { popped: string[]; minimum: number | null } {
    const task = input as { operations?: Array<Record<string, unknown>> } | null;
    const operations = task?.operations ?? [];
    const entries = new Map<string, number>();
    const popped: string[] = [];
    for (const operation of operations) {
        const kind = operation.kind;
        const key = String(operation.key ?? "");
        if (kind === "push") {
            entries.set(key, Number(operation.priority));
        } else if (kind === "decrease") {
            entries.set(key, Math.min(entries.get(key) ?? Infinity, Number(operation.priority)));
        } else if (kind === "pop") {
            let bestKey: string | null = null;
            let bestPriority = Infinity;
            for (const [candidate, priority] of entries) {
                if (priority < bestPriority) {
                    bestPriority = priority;
                    bestKey = candidate;
                }
            }
            if (bestKey !== null) {
                entries.delete(bestKey);
                popped.push(bestKey);
            }
        }
    }
    const priorities = [...entries.values()];
    return { popped, minimum: priorities.length ? Math.min(...priorities) : null };
}

describe("IndexedPriorityQueue", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line ?? -1).toBeGreaterThanOrEqual(0);
            expect(line ?? 0).toBeLessThan(indexedPriorityQueue.pseudocode?.length ?? 0);
            lines.add(line ?? -1);
        });
        expect([...lines].sort()).toEqual(
            (indexedPriorityQueue.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("keeps the position map a valid bijection and ends with heap order", () => {
        for (const frame of frames) {
            const heap = heapOf(frame);
            const positions = positionsOf(frame);
            expect(positions.size).toBe(heap.length);
            heap.forEach((entry, index) => {
                expect(positions.get(entry.key)).toBe(index);
            });
        }
        const finalHeap = heapOf(frames[frames.length - 1] as VisualFrame);
        finalHeap.forEach((entry, index) => {
            if (index > 0) {
                const parent = finalHeap[Math.floor((index - 1) / 2)];
                expect(parent?.priority ?? -Infinity).toBeLessThanOrEqual(entry.priority);
            }
        });
    });

    it("matches an independent sorted-array model", () => {
        const expected = oracle(indexedPriorityQueue.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta.popped).toBe(expected.popped.join(","));
        expect(last?.meta.minimum).toBe(expected.minimum);
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
