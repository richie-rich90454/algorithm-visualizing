/**
 * lawlers-algorithm.test.ts – Contract and brute-force optimality checks.
 */

import { describe, expect, it } from "vitest";
import lawler from "./lawlers-algorithm";

type Job = { id: string; processing: number; due: number };
type Config = { jobs: Job[]; precedence: Array<[string, string]> };

const config = lawler.defaultInput as Config;
const collect = () => [...lawler.run(lawler.defaultInput)];

const permutations = <T>(items: T[]): T[][] => {
    if (items.length <= 1) {
        return [items];
    }
    const result: T[][] = [];
    items.forEach((item, index) => {
        const rest = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const tail of permutations(rest)) {
            result.push([item, ...tail]);
        }
    });
    return result;
};

const maxLatenessOf = (order: string[]): number => {
    const byId = new Map(config.jobs.map((job) => [job.id, job]));
    let time = 0;
    let worst = -Number.MAX_SAFE_INTEGER;
    for (const id of order) {
        const job = byId.get(id) as Job;
        time += job.processing;
        worst = Math.max(worst, time - job.due);
    }
    return worst;
};

const isValidOrder = (order: string[]): boolean => {
    const position = new Map(order.map((id, index) => [id, index]));
    return config.precedence.every(
        ([before, after]) => (position.get(before) ?? -1) < (position.get(after) ?? -1),
    );
};

describe("Lawler's Algorithm", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lawler.pseudocode?.length ?? 0);
        });
    });

    it("finds the optimal maximum lateness by brute force", () => {
        const orders = permutations(config.jobs.map((job) => job.id)).filter(isValidOrder);
        expect(orders.length).toBeGreaterThan(0);
        const optimum = Math.min(...orders.map((order) => maxLatenessOf(order)));
        const final = collect().at(-1);
        expect(final?.meta.maxLateness).toBe(optimum);
        const order = String(final?.meta.order).split("→");
        expect(isValidOrder(order)).toBe(true);
        expect(maxLatenessOf(order)).toBe(optimum);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (lawler.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect().length).toBeLessThan(500);
    });
});
