/**
 * lpt-scheduling.test.ts – Contract and oracle checks for LPT scheduling.
 */

import { describe, expect, it } from "vitest";
import lpt from "./lpt-scheduling";

type Config = { jobs: number[]; machines: number };

const config = lpt.defaultInput as Config;
const collect = () => [...lpt.run(lpt.defaultInput)];

const oracleLpt = (jobs: number[], machines: number): { loads: number[]; makespan: number } => {
    const loads = new Array<number>(machines).fill(0);
    for (const job of [...jobs].sort((a, b) => b - a)) {
        let target = 0;
        for (let i = 1; i < machines; i += 1) {
            if (loads[i] < loads[target]) {
                target = i;
            }
        }
        loads[target] += job;
    }
    return { loads, makespan: Math.max(...loads) };
};

describe("Longest Processing Time Scheduling", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lpt.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(entity.metadata).toBeTypeOf("object");
            }
        });
    });

    it("matches an independent LPT oracle on loads and makespan", () => {
        const oracle = oracleLpt(config.jobs, config.machines);
        const final = collect().at(-1);
        expect(final?.meta.loads).toEqual(oracle.loads);
        expect(final?.meta.makespan).toBe(oracle.makespan);
    });

    it("respects the trivial lower bounds on the makespan", () => {
        const total = config.jobs.reduce((sum, job) => sum + job, 0);
        const makespan = oracleLpt(config.jobs, config.machines).makespan;
        expect(makespan).toBeGreaterThanOrEqual(Math.ceil(total / config.machines));
        expect(makespan).toBeGreaterThanOrEqual(Math.max(...config.jobs));
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (lpt.pseudocode?.length ?? 0); line += 1) {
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
