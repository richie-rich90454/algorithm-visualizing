import { describe, expect, it } from "vitest";
import mod from "./double-tree-tsp";

const collect = (input: unknown) => [...mod.run(input)];

function kruskal(cities: string[], distances: number[][]): number {
    const parent = cities.map((_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
    const pairs: Array<[number, number, number]> = [];
    for (let i = 0; i < cities.length; i += 1) {
        for (let j = i + 1; j < cities.length; j += 1) pairs.push([i, j, distances[i]![j]!]);
    }
    pairs.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
    let total = 0;
    let used = 0;
    for (const [a, b, w] of pairs) {
        if (find(a) !== find(b)) {
            parent[find(a)] = find(b);
            total += w;
            used += 1;
        }
        if (used === cities.length - 1) break;
    }
    return total;
}

describe("Double-Tree TSP Approximation", () => {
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
        expect(frames.length).toBeLessThan(500);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });

    it("returns a Hamiltonian tour no longer than twice the MST (independent oracle)", () => {
        const input = mod.defaultInput as { cities: string[]; distances: number[][] };
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        const tour = last.meta.tour as string[];

        expect([...tour].sort()).toEqual([...input.cities].sort());
        expect(new Set(tour).size).toBe(input.cities.length);

        const index = new Map(input.cities.map((city, i) => [city, i]));
        let length = 0;
        for (let i = 0; i < tour.length; i += 1) {
            length +=
                input.distances[index.get(tour[i]!)!]![index.get(tour[(i + 1) % tour.length]!)!]!;
        }
        expect(length).toBe(last.meta.tourLength);

        const mstWeight = kruskal(input.cities, input.distances);
        expect(mstWeight).toBe(last.meta.mstWeight);
        expect(length).toBeLessThanOrEqual(2 * mstWeight);
    });
});
