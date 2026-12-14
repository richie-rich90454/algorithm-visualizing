/**
 * quadratic-funding.test.ts - Independent closed-form oracle, pool
 * conservation, convexity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./quadratic-funding";

type Contribution = [string, string, number];

/** Independent closed-form evaluation of the quadratic funding rule. */
function oracle(projects: string[], contributions: Contribution[], pool: number): number[] {
    const total = new Map(projects.map((p) => [p, 0]));
    const roots = new Map(projects.map((p) => [p, 0]));
    for (const [, project, amount] of contributions) {
        if (!total.has(project)) {
            continue;
        }
        total.set(project, (total.get(project) ?? 0) + amount);
        roots.set(project, (roots.get(project) ?? 0) + Math.sqrt(amount));
    }
    const scores = projects.map((p) => {
        const root = roots.get(p) ?? 0;
        return root * root - (total.get(p) ?? 0);
    });
    const sum = scores.reduce((s, v) => s + Math.max(0, v), 0);
    return scores.map((v) => (sum > 0 ? (Math.max(0, v) / sum) * pool : 0));
}

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("Quadratic Funding", () => {
    const input = mod.defaultInput as {
        pool: number;
        projects: string[];
        contributions: Contribution[];
    };

    it("matches the closed-form matching allocation", () => {
        const last = lastFrame(input);
        const expected = oracle(input.projects, input.contributions, input.pool);
        const actual = (last.meta["allocations"] as number[]).map((v) => v as number);
        expect(actual).toHaveLength(expected.length);
        actual.forEach((value, index) => {
            expect(value).toBeCloseTo(expected[index] as number, 6);
        });
    });

    it("distributes exactly the pool", () => {
        const last = lastFrame(input);
        const actual = last.meta["allocations"] as number[];
        expect(actual.reduce((s, v) => s + (v as number), 0)).toBeCloseTo(input.pool, 6);
    });

    it("rewards many small contributors over one large contributor", () => {
        const many = lastFrame({
            pool: 100,
            projects: ["P"],
            contributions: [
                ["a", "P", 4],
                ["b", "P", 9],
            ],
        });
        const one = lastFrame({
            pool: 100,
            projects: ["P"],
            contributions: [["a", "P", 13]],
        });
        expect(many.meta["matchTotal"] as number).toBeCloseTo(12, 6);
        expect(one.meta["matchTotal"] as number).toBeCloseTo(0, 6);
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(input)];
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
