/** maximum-performance-of-a-team.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./maximum-performance-of-a-team";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every team of at most k engineers. */
function oracle(k: number, speed: number[], efficiency: number[]): number {
    const n = speed.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let size = 0;
        let sum = 0;
        let minEfficiency = Infinity;
        for (let i = 0; i < n; i += 1) {
            if (((mask >> i) & 1) === 0) continue;
            size += 1;
            sum += speed[i] as number;
            minEfficiency = Math.min(minEfficiency, efficiency[i] as number);
        }
        if (size > 0 && size <= k) best = Math.max(best, sum * minEfficiency);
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

describe("MaximumPerformanceOfATeam", () => {
    it("matches the subset oracle on random engineer sets", () => {
        const rnd = seeded(1383);
        for (let t = 0; t < 120; t += 1) {
            const n = Math.floor(rnd() * 10);
            const speed = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 10));
            const efficiency = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 10));
            const k = Math.floor(rnd() * 5);
            expect(finalResult(collect({ k, speed, efficiency }))).toBe(
                oracle(k, speed, efficiency),
            );
        }
    });

    it("handles k = 0, empty input, and a single engineer", () => {
        expect(finalResult(collect({ k: 0, speed: [5], efficiency: [9] }))).toBe(0);
        expect(finalResult(collect({ k: 3, speed: [], efficiency: [] }))).toBe(0);
        expect(finalResult(collect({ k: 2, speed: [7], efficiency: [4] }))).toBe(28);
    });

    it("never keeps more than k engineers in the heap", () => {
        const rnd = seeded(42);
        for (let t = 0; t < 40; t += 1) {
            const n = 1 + Math.floor(rnd() * 8);
            const speed = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 9));
            const efficiency = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 9));
            const k = 1 + Math.floor(rnd() * 3);
            for (const f of collect({ k, speed, efficiency })) {
                // The push frame deliberately shows the temporary overflow before eviction.
                if ((f.codeLineNumber ?? 0) >= 3)
                    expect(Number(f.meta.teamSize)).toBeLessThanOrEqual(k);
            }
        }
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
                sum: f.meta.sum,
                best: f.meta.best,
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
