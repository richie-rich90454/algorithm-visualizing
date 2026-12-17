import { describe, expect, it } from "vitest";
import mod from "./three-opt-tsp";

const collect = (input: unknown) => [...mod.run(input)];

describe("3-Opt TSP Local Search", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            for (const entity of frame.entities) {
                expect(typeof entity.id).toBe("string");
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata).toBe("object");
            }
        });
    });

    it("references every pseudocode line at least once", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates after a bounded number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        expect(frames.length).toBeLessThan(1000);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("returns a 3-opt local optimum (independent oracle)", () => {
        const input = mod.defaultInput as { cities: string[]; distances: number[][] };
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const tour = last.meta.tour as string[];
        const d = input.distances;
        const index = new Map(input.cities.map((city, i) => [city, i]));
        const tourIndices = tour.map((city) => index.get(city)!);

        expect([...tour].sort()).toEqual([...input.cities].sort());
        expect(new Set(tour).size).toBe(input.cities.length);

        const length = (order: number[]): number => {
            let total = 0;
            for (let i = 0; i < order.length; i += 1)
                total += d[order[i]!]![order[(i + 1) % order.length]!]!;
            return total;
        };
        expect(length(tourIndices)).toBe(last.meta.tourLength);

        const rev = (list: number[]) => [...list].reverse();
        let best = length(tourIndices);
        for (let a = 0; a < tourIndices.length - 3; a += 1) {
            for (let b = a + 1; b < tourIndices.length - 2; b += 1) {
                for (let c = b + 1; c < tourIndices.length - 1; c += 1) {
                    const A = tourIndices.slice(0, a + 1);
                    const B = tourIndices.slice(a + 1, b + 1);
                    const C = tourIndices.slice(b + 1, c + 1);
                    const D = tourIndices.slice(c + 1);
                    const options = [
                        [...A, ...B, ...C, ...D],
                        [...A, ...rev(B), ...C, ...D],
                        [...A, ...B, ...rev(C), ...D],
                        [...A, ...rev(B), ...rev(C), ...D],
                        [...A, ...C, ...B, ...D],
                        [...A, ...rev(C), ...B, ...D],
                        [...A, ...C, ...rev(B), ...D],
                        [...A, ...rev(C), ...rev(B), ...D],
                    ];
                    for (const option of options) best = Math.min(best, length(option));
                }
            }
        }
        expect(best).toBeGreaterThanOrEqual(length(tourIndices) - 1e-9);
    });
});
