/**
 * largest-values-from-labels.test.ts - Companion test.
 *
 * The oracle enumerates every subset of items, keeps the feasible ones
 * (at most numWanted items, at most useLimit per label), and returns the best
 * sum. It is exponential but independent of the module's greedy scan.
 */

import { describe, expect, it } from "vitest";
import mod from "./largest-values-from-labels";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(values: number[], labels: number[], numWanted: number, useLimit: number): number {
    const n = values.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let count = 0;
        let sum = 0;
        const perLabel = new Map<number, number>();
        let feasible = true;
        for (let index = 0; index < n; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            count += 1;
            sum += values[index] ?? 0;
            const label = labels[index] ?? 0;
            const used = (perLabel.get(label) ?? 0) + 1;
            perLabel.set(label, used);
            if (used > useLimit) {
                feasible = false;
                break;
            }
        }
        if (feasible && count <= numWanted) best = Math.max(best, sum);
    }
    return best;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Largest Values From Labels", () => {
    it("matches the exhaustive subset oracle", () => {
        const random = seeded(4242);
        for (let trial = 0; trial < 120; trial += 1) {
            const n = Math.floor(random() * 11);
            const values = Array.from({ length: n }, () => Math.floor(random() * 10));
            const labels = Array.from({ length: n }, () => Math.floor(random() * 3));
            const numWanted = Math.floor(random() * (n + 1));
            const useLimit = Math.floor(random() * 4);
            const frames = collect({ values, labels, numWanted, useLimit });
            const last = frames[frames.length - 1];
            expect(last?.meta.score, JSON.stringify({ values, labels, numWanted, useLimit })).toBe(
                oracle(values, labels, numWanted, useLimit),
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^item-\d+$/);
                expect(typeof entity.metadata.label).toBe("number");
                expect(typeof entity.metadata.taken).toBe("boolean");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates with empty input and zero limits", () => {
        const inputs: unknown[] = [
            { values: [], labels: [], numWanted: 3, useLimit: 1 },
            { values: [4, 9], labels: [1, 1], numWanted: 0, useLimit: 5 },
            { values: [4, 9], labels: [1, 1], numWanted: 5, useLimit: 0 },
            { values: [4], labels: [1], numWanted: 1, useLimit: 1 },
        ];
        for (const input of inputs) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
