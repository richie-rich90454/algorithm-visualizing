/**
 * vacuum-filter.test.ts - Compares lookups against a Set oracle and checks
 * that the bucket plus victim storage stays bounded.
 */

import { describe, expect, it } from "vitest";
import mod from "./vacuum-filter";

interface Operation {
    op: "insert" | "lookup" | "delete";
    key: string;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function randomOperations(random: () => number, keys: string[], count: number): Operation[] {
    const operations: Operation[] = [];
    for (let i = 0; i < count; i += 1) {
        const key = keys[Math.floor(random() * keys.length)] as string;
        const roll = random();
        if (roll < 0.45) operations.push({ op: "insert", key });
        else if (roll < 0.7) operations.push({ op: "delete", key });
        else operations.push({ op: "lookup", key });
    }
    return operations;
}

describe("Vacuum Filter", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(8);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("never reports a present key as absent", () => {
        const random = seeded(424242);
        const keys = Array.from({ length: 12 }, (_, index) => `key-${index}`);
        const operations = randomOperations(random, keys, 80);
        const frames = [...mod.run({ buckets: 8, slots: 4, victimCapacity: 4, operations })];

        const live = new Set<string>();
        const expected: Array<{ key: string; present: boolean }> = [];
        for (const operation of operations) {
            if (operation.op === "insert") live.add(operation.key);
            else if (operation.op === "delete") live.delete(operation.key);
            else expected.push({ key: operation.key, present: live.has(operation.key) });
        }

        const lookups = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(lookups.length).toBe(expected.length);
        expected.forEach((entry, index) => {
            const frame = lookups[index];
            expect(frame?.meta.key).toBe(entry.key);
            if (entry.present) expect(frame?.meta.result).toBe(true);
        });
    });

    it("keeps the bucket plus victim storage bounded", () => {
        const random = seeded(777);
        const keys = Array.from({ length: 10 }, (_, index) => `k${index}`);
        const operations = randomOperations(random, keys, 60);
        const buckets = 4;
        const slots = 3;
        const victimCapacity = 2;
        const frames = [...mod.run({ buckets, slots, victimCapacity, operations })];
        for (const frame of frames) {
            expect(Number(frame.meta.entries)).toBeLessThanOrEqual(buckets * slots + victimCapacity);
            expect(Number(frame.meta.victim)).toBeLessThanOrEqual(victimCapacity);
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
