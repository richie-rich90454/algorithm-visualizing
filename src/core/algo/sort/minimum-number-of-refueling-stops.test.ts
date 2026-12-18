/** minimum-number-of-refueling-stops.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./minimum-number-of-refueling-stops";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: try every subset of stations for small inputs. */
function oracle(target: number, startFuel: number, stations: number[][]): number {
    const sorted = stations
        .filter(([position]) => (position as number) <= target)
        .map(([position, fuel]) => [position, fuel] as [number, number])
        .sort((a, b) => a[0] - b[0]);
    const n = sorted.length;
    let best = Infinity;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let fuel = startFuel;
        let position = 0;
        let count = 0;
        let feasible = true;
        for (let i = 0; i < n; i += 1) {
            if (((mask >> i) & 1) === 0) continue;
            const [stationPos, stationFuel] = sorted[i] as [number, number];
            const cost = stationPos - position;
            if (cost > fuel) {
                feasible = false;
                break;
            }
            fuel -= cost;
            position = stationPos;
            fuel += stationFuel;
            count += 1;
        }
        if (feasible && position + fuel >= target) best = Math.min(best, count);
    }
    return best === Infinity ? -1 : best;
}

function finalResult(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.result ?? -2);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("MinimumRefuelingStops", () => {
    it("matches the subset oracle on random road layouts", () => {
        const rnd = seeded(871);
        for (let t = 0; t < 120; t += 1) {
            const target = 1 + Math.floor(rnd() * 25);
            const startFuel = Math.floor(rnd() * 9);
            const n = Math.floor(rnd() * 8);
            const stations = Array.from({ length: n }, () => [
                1 + Math.floor(rnd() * 15),
                Math.floor(rnd() * 11),
            ]);
            expect(finalResult(collect({ target, startFuel, stations }))).toBe(
                oracle(target, startFuel, stations),
            );
        }
    });

    it("handles zero target, no stations, and impossible trips", () => {
        expect(finalResult(collect({ target: 0, startFuel: 0, stations: [] }))).toBe(0);
        expect(finalResult(collect({ target: 5, startFuel: 10, stations: [] }))).toBe(0);
        expect(finalResult(collect({ target: 10, startFuel: 3, stations: [] }))).toBe(-1);
        expect(finalResult(collect({ target: 20, startFuel: 0, stations: [[5, 5]] }))).toBe(-1);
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
                reach: f.meta.reach,
                stops: f.meta.stops,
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
