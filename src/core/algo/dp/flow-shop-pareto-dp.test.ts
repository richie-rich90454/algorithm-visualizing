/**
 * flow-shop-pareto-dp.test.ts - Exhaustive permutation search as an
 * independent oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./flow-shop-pareto-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Simulate one job order and return its makespan. */
function makespanOf(order: number[], jobs: number[][], machines: number): number {
    const done = new Array<number>(machines).fill(0);
    for (const job of order) {
        let last = 0;
        for (let k = 0; k < machines; k += 1) {
            last = Math.max(last, done[k] ?? 0) + (jobs[job]?.[k] ?? 0);
            done[k] = last;
        }
    }
    return done[machines - 1] ?? 0;
}

/** Try every permutation of the jobs. */
function bruteForce(jobs: number[][]): number {
    const machines = Math.max(1, ...jobs.map((times) => times.length));
    const order: number[] = [];
    const used = new Set<number>();
    let best = Number.POSITIVE_INFINITY;
    const walk = (): void => {
        if (order.length === jobs.length) {
            best = Math.min(best, makespanOf(order, jobs, machines));
            return;
        }
        for (let job = 0; job < jobs.length; job += 1) {
            if (used.has(job)) continue;
            used.add(job);
            order.push(job);
            walk();
            order.pop();
            used.delete(job);
        }
    };
    walk();
    return best;
}

describe("Flow-Shop Scheduling (Pareto DP)", () => {
    it("matches exhaustive permutation search on several instances", () => {
        const instances = [
            [
                [2, 3, 2],
                [3, 1, 4],
                [1, 4, 2],
                [4, 2, 1],
            ],
            [
                [3, 2],
                [1, 5],
                [4, 1],
            ],
            [
                [1, 2, 3],
                [3, 2, 1],
                [2, 3, 1],
                [2, 1, 3],
                [1, 1, 1],
            ],
        ];
        for (const jobs of instances) {
            const last = frames({ jobs }).at(-1);
            expect(Number(last?.meta.makespan)).toBe(bruteForce(jobs));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
