/**
 * facility-location-primal-dual.test.ts - Brute-force optimum, dual lower
 * bound, approximation ratio, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./facility-location-primal-dual";

interface Input {
    opening: number[];
    connection: number[][];
}

/** Exhaustive optimum over facility subsets, written independently. */
function bruteForce(input: Input): number {
    const facilities = input.opening.length;
    let best = Infinity;
    for (let mask = 0; mask < 1 << facilities; mask += 1) {
        let cost = 0;
        for (let i = 0; i < facilities; i += 1) if (mask & (1 << i)) cost += input.opening[i] ?? 0;
        for (const row of input.connection) {
            let nearest = Infinity;
            for (let i = 0; i < facilities; i += 1) {
                if (mask & (1 << i)) nearest = Math.min(nearest, row[i] ?? Infinity);
            }
            cost += nearest;
        }
        best = Math.min(best, cost);
    }
    return best;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(random: () => number): Input {
    const facilities = 2 + Math.floor(random() * 3);
    const clients = 3 + Math.floor(random() * 3);
    return {
        opening: Array.from({ length: facilities }, () => 1 + Math.floor(random() * 6)),
        connection: Array.from({ length: clients }, () =>
            Array.from({ length: facilities }, () => Math.floor(random() * 7)),
        ),
    };
}

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Facility Location (Primal-Dual)", () => {
    it("is feasible and within a constant factor of the optimum", () => {
        const input = mod.defaultInput as Input;
        const last = drain().at(-1) as VisualFrame;
        const optimum = bruteForce(input);
        const cost = last.meta.cost as number;
        expect(cost).toBeGreaterThanOrEqual(optimum);
        expect(cost).toBeLessThanOrEqual(3 * optimum + 1e-6);
    });

    it("keeps the dual a lower bound on random instances", () => {
        const random = seeded(13579);
        for (let trial = 0; trial < 20; trial += 1) {
            const input = randomInput(random);
            const optimum = bruteForce(input);
            const frames = drain(input);
            const last = frames.at(-1) as VisualFrame;
            expect(last.meta.dual as number, `trial ${trial}`).toBeLessThanOrEqual(optimum + 1e-6);
            expect(last.meta.cost as number, `trial ${trial}`).toBeLessThanOrEqual(3 * optimum + 1e-6);
        }
    });

    it("assigns every client to a facility that is open", () => {
        const last = drain().at(-1) as VisualFrame;
        const assignment = last.meta.assignment as string[];
        const open = new Set(last.meta.openFacilities as string[]);
        expect(assignment.length).toBe((last.meta.clients as number));
        for (const entry of assignment) {
            const target = entry.split("→")[1] as string;
            expect(open.has(target)).toBe(true);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
