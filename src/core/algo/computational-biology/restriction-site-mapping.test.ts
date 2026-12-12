/**
 * restriction-site-mapping.test.ts - Brute-force interpoint-distance oracle,
 * randomized instances, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./restriction-site-mapping";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function distances(positions: number[]): number[] {
    const result: number[] = [];
    for (let i = 0; i < positions.length; i += 1) {
        for (let j = i + 1; j < positions.length; j += 1) {
            result.push(Math.abs((positions[i] as number) - (positions[j] as number)));
        }
    }
    return result.sort((a, b) => a - b);
}

function sameMultiset(a: number[], b: number[]): boolean {
    if (a.length !== b.length) return false;
    const left = [...a].sort((x, y) => x - y);
    const right = [...b].sort((x, y) => x - y);
    return left.every((value, index) => value === right[index]);
}

/** Every subset of interior positions whose pairwise distances equal the input. */
function bruteForce(fragments: number[]): number[][] {
    const length = Math.max(...fragments);
    const interior = length - 1;
    const solutions: number[][] = [];
    for (let mask = 0; mask < 1 << interior; mask += 1) {
        const positions = [0, length];
        for (let bit = 0; bit < interior; bit += 1) {
            if ((mask >> bit) & 1) positions.push(bit + 1);
        }
        if (sameMultiset(distances(positions), fragments))
            solutions.push(positions.sort((a, b) => a - b));
    }
    return solutions;
}

function finalSolution(frames: VisualFrame[]): number[] {
    return (frames[frames.length - 1]?.meta["solution"] as number[]) ?? [];
}

describe("Restriction Site Mapping", () => {
    it("returns a map whose interpoint distances equal the input multiset", () => {
        const input = mod.defaultInput as { fragments: number[] };
        const frames = collect();
        checkFrames(frames, true);
        const solution = finalSolution(frames);
        expect(solution).toContain(0);
        expect(solution).toContain(Math.max(...input.fragments));
        expect(sameMultiset(distances(solution), input.fragments)).toBe(true);
        const all = bruteForce(input.fragments);
        expect(all.length).toBeGreaterThan(0);
        expect(all.some((candidate) => sameMultiset(candidate, solution))).toBe(true);
    });

    it("solves random partial digests generated from a known map", () => {
        let seed = 2027;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const length = 6 + Math.floor(rand() * 5);
            const interior = 1 + Math.floor(rand() * 3);
            const positions = new Set<number>([0, length]);
            while (positions.size < interior + 2)
                positions.add(1 + Math.floor(rand() * (length - 1)));
            const fragments = distances([...positions]);
            const frames = collect({ fragments });
            checkFrames(frames, false);
            const solution = finalSolution(frames);
            expect(sameMultiset(distances(solution), fragments)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect());
        const second = JSON.stringify(collect());
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
