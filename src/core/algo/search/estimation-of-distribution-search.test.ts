/**
 * estimation-of-distribution-search.test.ts – Behavioral tests for the
 * Estimation of Distribution search.
 */
import { describe, expect, it } from "vitest";
import mod from "./estimation-of-distribution-search";

const collect = (input: unknown) => [...mod.run(input)];

const tasks: unknown[] = [
    mod.defaultInput,
    { target: "1111", populationSize: 6, generations: 4 },
    { target: "0", populationSize: 2, generations: 1 },
];

function score(bits: string, target: string): number {
    let total = 0;
    for (let i = 0; i < target.length; i += 1) if (bits[i] === target[i]) total += 1;
    return total;
}

describe("Estimation of Distribution Search", () => {
    it("reports a best string whose fitness matches an independent evaluation", () => {
        for (const task of tasks) {
            const target = (task as { target?: string }).target ?? "101101";
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            const best = String(last?.meta.best ?? "");
            expect(best.length).toBe(target.length);
            expect(last?.meta.bestFitness).toBe(score(best, target));
            expect(last?.meta.bestFitness).toBeGreaterThanOrEqual(1);
        }
    });

    it("never loses the best fitness thanks to elitism", () => {
        const frames = collect(mod.defaultInput);
        const bestSoFar = frames.map((frameData) => Number(frameData.meta.bestFitness));
        for (let i = 1; i < bestSoFar.length; i += 1) {
            expect(bestSoFar[i]).toBeGreaterThanOrEqual(bestSoFar[i - 1] ?? 0);
        }
    });

    it("emits well-shaped grid frames with in-range pseudocode indices", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frameData, index) => {
            expect(frameData.stepNumber).toBe(index);
            expect(frameData.layout).toBe("grid");
            expect(Array.isArray(frameData.edges)).toBe(true);
            expect(frameData.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frameData.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frameData.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
                expect(["0", "1"]).toContain(String(entity.value));
            }
        });
    });

    it("terminates and is deterministic", () => {
        for (const task of tasks) {
            const first = collect(task);
            expect(first.length).toBeGreaterThan(0);
            expect(first.length).toBeLessThan(500);
            expect(JSON.stringify(first)).toBe(JSON.stringify(collect(task)));
        }
    });

    it("references every pseudocode line at least once on the default input", () => {
        const used = new Set(
            collect(mod.defaultInput).map((frameData) => frameData.codeLineNumber),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
