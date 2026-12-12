/**
 * moore-hodgson-scheduling.test.ts - Exhaustive subset oracle, frame shape,
 * determinism, and termination for Moore-Hodgson.
 */

import { describe, expect, it } from "vitest";
import mod from "./moore-hodgson-scheduling";

interface Job {
    id: string;
    p: number;
    d: number;
}

/** A subset is feasible when it meets every due date in EDD order. */
function feasible(subset: Job[]): boolean {
    let t = 0;
    for (const job of [...subset].sort((x, y) => x.d - y.d)) {
        t += job.p;
        if (t > job.d) {
            return false;
        }
    }
    return true;
}

/** Exhaustive maximum cardinality of a feasible on-time subset. */
function optimalOnTime(jobs: Job[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << jobs.length; mask += 1) {
        const subset = jobs.filter((_, index) => (mask & (1 << index)) !== 0);
        if (subset.length > best && feasible(subset)) {
            best = subset.length;
        }
    }
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Moore-Hodgson Scheduling", () => {
    it("matches the exhaustive optimum on the default input", () => {
        const jobs = (mod.defaultInput as { jobs: Job[] }).jobs;
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]?.meta["onTime"]).toBe(optimalOnTime(jobs));
    });

    it("matches the exhaustive optimum on random instances", () => {
        const random = seeded(97531);
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 1 + Math.floor(random() * 8);
            const jobs = Array.from({ length: n }, (_, i) => ({
                id: `J${i}`,
                p: 1 + Math.floor(random() * 5),
                d: 1 + Math.floor(random() * 15),
            }));
            const frames = [...mod.run({ jobs })];
            expect(frames[frames.length - 1]?.meta["onTime"], `trial ${trial}`).toBe(
                optimalOnTime(jobs),
            );
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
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
