/**
 * weighted-reservoir-sampling.test.ts – Property checks for A-Res.
 *
 * An independent reference uses a sorted array instead of a min-heap and the
 * same deterministic draws, so the final sample must match exactly. The test
 * also checks the heap property on every frame and the dominance property of a
 * very heavy item.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weighted-reservoir-sampling";

interface WeightedItem {
    id: string;
    weight: number;
}

interface Task {
    items: WeightedItem[];
    k: number;
}

const input = mod.defaultInput as Task;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function hashString(text: string, seed: number): number {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    for (let i = 0; i < text.length; i += 1) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
        h ^= h >>> 13;
    }
    h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
}

function keyOf(item: WeightedItem): number {
    const u = (hashString(item.id, 7) + 1) / 4294967297;
    return Math.pow(u, 1 / Math.max(item.weight, 0.0001));
}

function oracle(items: WeightedItem[], k: number): string[] {
    const kept: { id: string; key: number }[] = [];
    for (const item of items) {
        const key = keyOf(item);
        if (kept.length < k) {
            kept.push({ id: item.id, key });
        } else {
            const minimum = kept.reduce((best, entry) => (entry.key < best.key ? entry : best), kept[0] as { id: string; key: number });
            if (key > minimum.key) {
                kept[kept.indexOf(minimum)] = { id: item.id, key };
            }
        }
        kept.sort((a, b) => a.key - b.key || a.id.localeCompare(b.id));
    }
    return [...kept].sort((a, b) => b.key - a.key || a.id.localeCompare(b.id)).map((entry) => entry.id);
}

describe("WeightedReservoirSampling", () => {
    it("matches an independent sorted-array reservoir", () => {
        const last = drain().at(-1) as VisualFrame;
        expect(last.meta.sample).toEqual(oracle(input.items, input.k));
    });

    it("keeps the heap property and the size bound on every frame", () => {
        for (const frame of drain()) {
            const keys = frame.meta.keys as number[];
            expect(keys.length).toBeLessThanOrEqual(input.k);
            for (let i = 1; i < keys.length; i += 1) {
                const parent = Math.floor((i - 1) / 2);
                expect(keys[parent]).toBeLessThanOrEqual(keys[i] as number);
            }
            const sample = frame.meta.sample as string[];
            expect(new Set(sample).size).toBe(sample.length);
        }
    });

    it("always keeps a dominant item", () => {
        const last = drain({
            items: [
                { id: "x", weight: 1000 },
                { id: "y", weight: 1 },
                { id: "z", weight: 1 },
            ],
            k: 1,
        }).at(-1) as VisualFrame;
        expect(last.meta.sample).toEqual(["x"]);
    });

    it("emits well-formed grid frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
