/**
 * weighted-caching-dp.test.ts - Exhaustive eviction oracle, Belady optimality
 * for uniform costs, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./weighted-caching-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Case {
    pages: number;
    capacity: number;
    requests: number[];
    costs: number[];
}

/** Exhaustive search over every eviction decision, written independently. */
function brute(task: Case): number {
    const { requests, costs, capacity } = task;
    const solve = (time: number, cache: number[]): number => {
        if (time === requests.length) return 0;
        const page = requests[time] as number;
        if (cache.includes(page)) return solve(time + 1, cache);
        const fetch = costs[page] as number;
        if (cache.length < capacity) {
            return fetch + solve(time + 1, [...cache, page].sort((a, b) => a - b));
        }
        let best = Number.POSITIVE_INFINITY;
        for (let slot = 0; slot < cache.length; slot += 1) {
            const next = [...cache];
            next[slot] = page;
            next.sort((a, b) => a - b);
            best = Math.min(best, fetch + solve(time + 1, next));
        }
        return best;
    };
    return solve(0, []);
}

/** Belady's farthest-in-future rule, optimal when every fetch costs the same. */
function belady(task: Case): number {
    const { requests, capacity, costs } = task;
    let cache: number[] = [];
    let total = 0;
    for (let time = 0; time < requests.length; time += 1) {
        const page = requests[time] as number;
        if (cache.includes(page)) continue;
        total += costs[page] as number;
        if (cache.length < capacity) {
            cache.push(page);
            continue;
        }
        let victim = cache[0] as number;
        let farthest = -1;
        for (const resident of cache) {
            const nextUse = requests.indexOf(resident, time + 1);
            const distance = nextUse === -1 ? Number.POSITIVE_INFINITY : nextUse;
            if (distance > farthest) {
                farthest = distance;
                victim = resident;
            }
        }
        cache = cache.map((resident) => (resident === victim ? page : resident));
    }
    return total;
}

describe("Weighted Offline Caching", () => {
    it("matches exhaustive search on several weighted sequences", () => {
        const cases: Case[] = [
            { pages: 3, capacity: 2, requests: [0, 1, 2, 0, 1, 2], costs: [5, 1, 3] },
            { pages: 4, capacity: 2, requests: [0, 1, 2, 0, 1, 3, 0, 2], costs: [5, 3, 4, 2] },
            { pages: 3, capacity: 1, requests: [0, 1, 0, 2, 1, 0], costs: [2, 7, 1] },
            { pages: 4, capacity: 3, requests: [0, 1, 2, 3, 0, 1, 2, 3], costs: [1, 9, 2, 8] },
        ];
        for (const task of cases) {
            const frames = collect(task);
            expect(frames.at(-1)?.meta["answer"]).toBe(brute(task));
        }
    });

    it("agrees with Belady when all fetch costs are equal", () => {
        const task: Case = {
            pages: 4,
            capacity: 2,
            requests: [0, 1, 2, 0, 1, 3, 0, 2, 1, 3],
            costs: [1, 1, 1, 1],
        };
        expect(collect(task).at(-1)?.meta["answer"]).toBe(belady(task));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});
