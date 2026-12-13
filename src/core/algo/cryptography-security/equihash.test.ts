/**
 * equihash.test.ts - Brute-force zero-xor oracle, round invariants, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./equihash";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const entity of frame.entities) {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("cell");
            expect(Number.isInteger(entity.value as number)).toBe(true);
            expect(entity.metadata["indices"]).toBeTypeOf("string");
        }
    });
}

/** Count subsets of exactly `size` indices whose hashes xor to zero. */
function bruteForceZeroXor(hashes: number[], size: number): number {
    let count = 0;
    const chosen: number[] = [];
    const walk = (start: number, acc: number): void => {
        if (chosen.length === size) {
            if (acc === 0) count += 1;
            return;
        }
        for (let i = start; i <= hashes.length - (size - chosen.length); i += 1) {
            chosen.push(i);
            walk(i + 1, (acc ^ (hashes[i] ?? 0)) >>> 0);
            chosen.pop();
        }
    };
    walk(0, 0);
    return count;
}

function solve(input: unknown): { frames: VisualFrame[]; final: VisualFrame } {
    const frames = [...mod.run(input)];
    checkFrames(frames);
    return { frames, final: frames[frames.length - 1] as VisualFrame };
}

describe("Equihash", () => {
    it("reports a valid zero-xor solution for the default instance", () => {
        const { final } = solve(mod.defaultInput);
        const meta = final.meta as Record<string, unknown>;
        const solution = meta["solution"] as number[];
        const hashes = meta["hashes"] as number[];
        expect(meta["found"]).toBe(true);
        expect(solution.length).toBe(8);
        expect(new Set(solution).size).toBe(8);
        let xor = 0;
        for (const index of solution) {
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThan(hashes.length);
            xor = (xor ^ (hashes[index] ?? 0)) >>> 0;
        }
        expect(xor).toBe(0);
        expect(hashes).toHaveLength(32);
    });

    it("solves a smaller n = 9, k = 2 instance and matches the oracle", () => {
        const { final } = solve({ n: 9, k: 2 });
        const meta = final.meta as Record<string, unknown>;
        const solution = meta["solution"] as number[];
        const hashes = meta["hashes"] as number[];
        expect(meta["n"]).toBe(9);
        expect(meta["c"]).toBe(3);
        expect(meta["found"]).toBe(true);
        expect(solution.length).toBe(4);
        let xor = 0;
        for (const index of solution) xor = (xor ^ (hashes[index] ?? 0)) >>> 0;
        expect(xor).toBe(0);
        expect(bruteForceZeroXor(hashes, 4)).toBeGreaterThan(0);
    });

    it("keeps r*c low bits zero after r pairing rounds", () => {
        const { frames } = solve(mod.defaultInput);
        const c = frames[0]?.meta["c"] as number;
        let checked = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber !== 4) continue;
            const round = frame.meta["round"] as number;
            const modulus = 2 ** (round * c);
            for (const entity of frame.entities) {
                expect((entity.value as number) % modulus).toBe(0);
            }
            checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("is deterministic across runs", () => {
        const first = solve(mod.defaultInput).frames;
        const second = solve(mod.defaultInput).frames;
        expect(first.length).toBe(second.length);
        const firstFinal = first[first.length - 1]?.meta as Record<string, unknown>;
        const secondFinal = second[second.length - 1]?.meta as Record<string, unknown>;
        expect(firstFinal["solution"]).toEqual(secondFinal["solution"]);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
    });
});
