import { describe, expect, it } from "vitest";
import mod from "./preemptive-deadline-scheduling";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;
type Job = [number, number, number];

/** Independent oracle: earliest-deadline-first is optimal for preemption. */
function edfFeasible(jobs: Job[]): boolean {
    const remain = jobs.map(([, , p]) => p);
    const minT = Math.min(...jobs.map(([r]) => r));
    const maxT = Math.max(...jobs.map(([, d]) => d));
    for (let t = minT; t < maxT; t += 1) {
        let best = -1;
        for (let j = 0; j < jobs.length; j += 1) {
            const job = jobs[j] as Job;
            if ((remain[j] ?? 0) > 0 && job[0] <= t) {
                if (best === -1 || job[1] < (jobs[best] as Job)[1]) best = j;
            }
        }
        if (best === -1) continue;
        if ((jobs[best] as Job)[1] <= t) return false;
        remain[best] = (remain[best] ?? 0) - 1;
    }
    return remain.every((value) => value === 0);
}

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Preemptive Deadline Scheduling", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("matches earliest-deadline-first on several instances", () => {
        const instances: Job[][] = [
            [
                [0, 4, 2],
                [1, 5, 2],
                [3, 6, 1],
                [0, 6, 1],
            ],
            [[0, 2, 3]],
            [
                [0, 10, 5],
                [0, 10, 5],
            ],
            [
                [0, 4, 3],
                [2, 4, 2],
            ],
            [
                [0, 3, 1],
                [1, 3, 1],
                [2, 3, 1],
            ],
        ];
        for (const jobs of instances) {
            const frames = [...mod.run({ jobs })];
            const last = frames[frames.length - 1];
            expect(Boolean(last?.meta.feasible)).toBe(edfFeasible(jobs));
        }
    });

    it("produces a schedule that respects every window and processing time", () => {
        const jobs: Job[] = [
            [0, 4, 2],
            [1, 5, 2],
            [3, 6, 1],
            [0, 6, 1],
        ];
        const frames = [...mod.run({ jobs })];
        const last = frames[frames.length - 1] as Frame;
        const slots = new Map<number, string>();
        for (const entity of last.entities) {
            if (!entity.id.startsWith("gantt-")) continue;
            const t = Number(entity.id.slice("gantt-".length));
            if (typeof entity.value === "string" && entity.value.length > 0) {
                slots.set(t, entity.value);
            }
        }
        const counts = new Map<string, number>();
        for (const [t, who] of slots) {
            const j = Number(who.slice(1));
            const job = jobs[j] as Job;
            expect(t).toBeGreaterThanOrEqual(job[0]);
            expect(t).toBeLessThan(job[1]);
            counts.set(who, (counts.get(who) ?? 0) + 1);
        }
        jobs.forEach((job, j) => {
            expect(counts.get(`J${j}`) ?? 0).toBe(job[2]);
        });
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
