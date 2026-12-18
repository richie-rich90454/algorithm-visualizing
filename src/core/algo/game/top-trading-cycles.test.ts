/**
 * top-trading-cycles.test.ts - Known instance, permutation, Pareto efficiency
 * by brute force, individual rationality, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./top-trading-cycles";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

function ranks(preferences: number[][]): number[][] {
    return preferences.map((row) => {
        const rank = new Array<number>(row.length).fill(0);
        row.forEach((house, index) => {
            rank[house] = index;
        });
        return rank;
    });
}

function permutations(n: number): number[][] {
    if (n <= 1) return [Array.from({ length: n }, (_, i) => i)];
    const out: number[][] = [];
    for (const rest of permutations(n - 1)) {
        for (let position = 0; position <= rest.length; position += 1) {
            const next = rest.slice();
            next.splice(position, 0, n - 1);
            out.push(next);
        }
    }
    return out;
}

function paretoEfficient(allocation: number[], rank: number[][]): boolean {
    const n = allocation.length;
    for (const candidate of permutations(n)) {
        let better = false;
        let worse = false;
        for (let i = 0; i < n; i += 1) {
            const delta =
                (rank[i]![candidate[i]!] as number) - (rank[i]![allocation[i]!] as number);
            if (delta < 0) better = true;
            if (delta > 0) worse = true;
        }
        if (better && !worse) return false;
    }
    return true;
}

function individuallyRational(allocation: number[], rank: number[][]): boolean {
    return allocation.every(
        (house, agent) => (rank[agent]![house] as number) <= (rank[agent]![agent] as number),
    );
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function randomPreferences(n: number, random: () => number): number[][] {
    return Array.from({ length: n }, () => {
        const row = Array.from({ length: n }, (_, i) => i);
        for (let i = n - 1; i > 0; i -= 1) {
            const j = Math.floor(random() * (i + 1));
            [row[i], row[j]] = [row[j] as number, row[i] as number];
        }
        return row;
    });
}

describe("Top Trading Cycles", () => {
    it("produces the expected allocation on the default instance", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        expect(frames[frames.length - 1]!.meta["assignment"]).toEqual([1, 0, 3, 2]);
    });

    it("is individually rational and Pareto efficient on random instances", () => {
        const random = makeRandom(2024);
        for (const n of [3, 4]) {
            for (let trial = 0; trial < 12; trial += 1) {
                const preferences = randomPreferences(n, random);
                const frames = [...mod.run({ preferences, agents: n })];
                checkFrames(frames, n);
                const allocation = frames[frames.length - 1]!.meta["assignment"] as number[];
                expect([...allocation].sort((a, b) => a - b)).toEqual(
                    Array.from({ length: n }, (_, i) => i),
                );
                const rank = ranks(preferences);
                expect(individuallyRational(allocation, rank)).toBe(true);
                expect(paretoEfficient(allocation, rank)).toBe(true);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
