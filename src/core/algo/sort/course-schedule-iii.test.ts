/** course-schedule-iii.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./course-schedule-iii";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every subset for small inputs and check feasibility. */
function oracle(courses: number[][]): number {
    const n = courses.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const chosen: number[][] = [];
        for (let i = 0; i < n; i += 1) if ((mask >> i) & 1) chosen.push(courses[i] as number[]);
        chosen.sort((a, b) => (a[1] as number) - (b[1] as number));
        let time = 0;
        let feasible = true;
        for (const [duration, lastDay] of chosen) {
            time += duration as number;
            if (time > (lastDay as number)) {
                feasible = false;
                break;
            }
        }
        if (feasible) best = Math.max(best, chosen.length);
    }
    return best;
}

function finalResult(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.result ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("CourseScheduleIII", () => {
    it("matches the subset oracle on random course lists", () => {
        const rnd = seeded(630);
        for (let t = 0; t < 100; t += 1) {
            const n = Math.floor(rnd() * 9);
            const input = Array.from({ length: n }, () => [
                1 + Math.floor(rnd() * 10),
                1 + Math.floor(rnd() * 30),
            ]);
            expect(finalResult(collect(input))).toBe(oracle(input));
        }
    });

    it("keeps only a feasible set in the final frame", () => {
        const rnd = seeded(1250);
        for (let t = 0; t < 40; t += 1) {
            const n = 1 + Math.floor(rnd() * 8);
            const input = Array.from({ length: n }, () => [
                1 + Math.floor(rnd() * 10),
                1 + Math.floor(rnd() * 25),
            ]);
            const frames = collect(input);
            const last = frames[frames.length - 1]!;
            const kept = last.entities
                .filter((e) => e.state === "sorted")
                .map(
                    (e) =>
                        [Number(e.metadata.duration), Number(e.metadata.lastDay)] as [
                            number,
                            number,
                        ],
                )
                .sort((a, b) => a[1] - b[1]);
            let time = 0;
            for (const [duration, lastDay] of kept) {
                time += duration;
                expect(time).toBeLessThanOrEqual(lastDay);
            }
            expect(kept.length).toBe(Number(last.meta.result));
        }
    });

    it("handles empty and impossible schedules", () => {
        expect(finalResult(collect([]))).toBe(0);
        expect(finalResult(collect([[5, 3]]))).toBe(0);
        expect(
            finalResult(
                collect([
                    [2, 5],
                    [4, 6],
                ]),
            ),
        ).toBe(2);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
                load: f.meta.load,
                kept: f.meta.kept,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
