/**
 * count-all-possible-routes.test.ts - Recursive route enumeration oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./count-all-possible-routes";

interface RouteInput {
    locations: number[];
    start: number;
    finish: number;
    fuel: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every route, counting each arrival at the finish. */
function brute(locations: number[], start: number, finish: number, fuel: number): number {
    const n = locations.length;
    let count = 0;
    const go = (city: number, remaining: number): void => {
        if (city === finish) count += 1;
        for (let next = 0; next < n; next += 1) {
            if (next === city) continue;
            const cost = Math.abs((locations[city] ?? 0) - (locations[next] ?? 0));
            if (cost > 0 && cost <= remaining) go(next, remaining - cost);
        }
    };
    go(start, fuel);
    return count % 1_000_000_007;
}

describe("Count All Possible Routes", () => {
    it("matches route enumeration on small inputs", () => {
        const cases: RouteInput[] = [
            { locations: [2, 3, 6, 8, 5], start: 0, finish: 2, fuel: 5 },
            { locations: [0, 1], start: 0, finish: 1, fuel: 3 },
            { locations: [0, 2, 5], start: 0, finish: 2, fuel: 4 },
            { locations: [4, 3, 1], start: 1, finish: 0, fuel: 6 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(
                brute(input.locations, input.start, input.finish, input.fuel),
            );
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
