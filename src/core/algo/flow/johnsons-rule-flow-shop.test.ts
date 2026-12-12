/**
 * johnsons-rule-flow-shop.test.ts - Exhaustive permutation oracle, frame shape,
 * determinism, and termination for Johnson's rule.
 */

import { describe, expect, it } from "vitest";
import mod from "./johnsons-rule-flow-shop";

interface Job {
    id: string;
    a: number;
    b: number;
}

/** Independent makespan for a fixed order on two machines. */
function makespan(order: Job[]): number {
    let aFree = 0;
    let bFree = 0;
    for (const job of order) {
        aFree += job.a;
        bFree = Math.max(bFree, aFree) + job.b;
    }
    return bFree;
}

/** Exhaustive optimum over every permutation. */
function optimalMakespan(jobs: Job[]): number {
    let best = Infinity;
    const used = new Array<boolean>(jobs.length).fill(false);
    const rec = (order: Job[]): void => {
        if (order.length === jobs.length) {
            best = Math.min(best, makespan(order));
            return;
        }
        jobs.forEach((job, index) => {
            if (!used[index]) {
                used[index] = true;
                order.push(job);
                rec(order);
                order.pop();
                used[index] = false;
            }
        });
    };
    rec([]);
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Johnson's Rule (Flow Shop)", () => {
    it("matches the exhaustive optimum on the default input", () => {
        const jobs = (mod.defaultInput as { jobs: Job[] }).jobs;
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]?.meta["makespan"]).toBe(optimalMakespan(jobs));
    });

    it("matches the exhaustive optimum on random small instances", () => {
        const random = seeded(24680);
        for (let trial = 0; trial < 25; trial += 1) {
            const n = 1 + Math.floor(random() * 6);
            const jobs = Array.from({ length: n }, (_, i) => ({
                id: `T${i}`,
                a: 1 + Math.floor(random() * 6),
                b: 1 + Math.floor(random() * 6),
            }));
            const frames = [...mod.run({ jobs })];
            expect(frames[frames.length - 1]?.meta["makespan"], `trial ${trial}`).toBe(
                optimalMakespan(jobs),
            );
        }
    });

    it("emits a well-formed frame sequence using every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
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
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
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
