/**
 * large-neighborhood-search.test.ts – Oracle, shape, termination and
 * determinism checks for Large Neighborhood Search.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./large-neighborhood-search";

const CITIES: Array<[number, number]> = [
    [0, 0],
    [4, 1],
    [7, 4],
    [5, 8],
    [1, 7],
    [-3, 4],
    [-1, 1],
    [3, 4],
];

function tourCost(tour: number[]): number {
    let total = 0;
    for (let index = 0; index < tour.length; index += 1) {
        const [ax, ay] = CITIES[tour[index] as number] as [number, number];
        const [bx, by] = CITIES[tour[(index + 1) % tour.length] as number] as [number, number];
        total += Math.hypot(ax - bx, ay - by);
    }
    return total;
}

/** Independent oracle: brute force over all tours that start at city 0. */
function optimalCost(): number {
    const rest = [1, 2, 3, 4, 5, 6, 7];
    let best = Number.POSITIVE_INFINITY;
    const walk = (prefix: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            best = Math.min(best, tourCost([0, ...prefix]));
            return;
        }
        remaining.forEach((city, index) => {
            walk([...prefix, city], [...remaining.slice(0, index), ...remaining.slice(index + 1)]);
        });
    };
    walk([], rest);
    return best;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Large Neighborhood Search", () => {
    it("emits well-formed frames and terminates", () => {
        checkShape(collect());
    });

    it("stays between the brute-force optimum and the starting tour", () => {
        const optimal = optimalCost();
        const frames = collect({ iterations: 8, destroy: 3 });
        const initial = frames[0]?.meta["cost"] as number;
        const last = frames[frames.length - 1];
        const final = last?.meta["cost"] as number;
        expect(final).toBeGreaterThanOrEqual(optimal - 1e-9);
        expect(final).toBeLessThanOrEqual(initial + 1e-9);
        expect(final).toBeLessThan(initial);
    });

    it("always keeps a valid permutation of the cities", () => {
        for (const frame of collect()) {
            const cities = frame.entities
                .map((entity) => entity.value as number)
                .sort((a, b) => a - b);
            expect(cities).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ iterations: 10, destroy: 4 }))).toBe(
            JSON.stringify(collect({ iterations: 10, destroy: 4 })),
        );
    });
});
