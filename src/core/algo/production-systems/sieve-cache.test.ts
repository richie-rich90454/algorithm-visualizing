/** sieve-cache.test.ts - Invariants, independent reference, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { simulateSieve } from "./sieve-cache";
import type { VisualFrame } from "@/types";

/** Independent reference built oldest-first with an object-identity hand. */
function reference(
    references: number[],
    capacity: number,
): Array<{ hit: boolean; evicted: number | null; cache: number[] }> {
    const slots: Array<{ key: number; visited: boolean }> = [];
    let hand: { key: number; visited: boolean } | null = null;
    const out: Array<{ hit: boolean; evicted: number | null; cache: number[] }> = [];
    for (const ref of references) {
        const existing = slots.find((slot) => slot.key === ref);
        let evicted: number | null = null;
        if (existing) {
            existing.visited = true;
        } else {
            if (slots.length >= capacity) {
                if (!hand || !slots.includes(hand)) hand = slots[0] ?? null;
                let guard = 0;
                while (hand && hand.visited && guard <= slots.length) {
                    hand.visited = false;
                    const index = slots.indexOf(hand);
                    hand =
                        index < slots.length - 1 ? (slots[index + 1] ?? null) : (slots[0] ?? null);
                    guard += 1;
                }
                if (hand) {
                    evicted = hand.key;
                    const index = slots.indexOf(hand);
                    slots.splice(index, 1);
                    hand = index < slots.length ? (slots[index] ?? null) : (slots[0] ?? null);
                }
            }
            slots.push({ key: ref, visited: false });
        }
        out.push({ hit: Boolean(existing), evicted, cache: slots.map((slot) => slot.key) });
    }
    return out;
}

function checkFrames(frames: VisualFrame[], capacity: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(capacity);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SIEVE cache", () => {
    it("keeps the capacity and membership invariants", () => {
        const references = [1, 2, 3, 1, 4, 2, 5, 1, 2, 3, 4, 1, 6, 1, 6];
        const capacity = 3;
        const steps = simulateSieve(references, capacity);
        let previous: number[] = [];
        for (const step of steps) {
            expect(step.cache.length).toBeLessThanOrEqual(capacity);
            expect(new Set(step.cache).size).toBe(step.cache.length);
            if (step.hit) {
                expect(previous).toContain(step.ref);
                expect(step.evicted).toBeNull();
                expect(step.cache).toEqual(previous);
            } else {
                expect(previous).not.toContain(step.ref);
                expect(step.cache).toContain(step.ref);
                if (previous.length >= capacity) expect(step.evicted).not.toBeNull();
            }
            previous = step.cache;
        }
    });

    it("agrees with an independent oldest-first reference", () => {
        let seed = 24680;
        const rand = () => {
            seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const capacity = 1 + Math.floor(rand() * 5);
            const references = Array.from({ length: 30 }, () => Math.floor(rand() * 9));
            const steps = simulateSieve(references, capacity);
            const expected = reference(references, capacity);
            steps.forEach((step, index) => {
                expect(step.hit).toBe(expected[index]?.hit);
                expect(step.evicted).toBe(expected[index]?.evicted);
                expect([...step.cache].sort((a, b) => a - b)).toEqual(
                    [...(expected[index]?.cache ?? [])].sort((a, b) => a - b),
                );
            });
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as { references: number[]; capacity: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.capacity);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(input)]).toEqual(frames);
    });
});
