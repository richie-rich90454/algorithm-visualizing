/**
 * scatter-search.test.ts – Oracle, shape, termination and determinism checks
 * for Scatter Search.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./scatter-search";

const LENGTH = 8;
const TARGET = [1, 0, 1, 1, 0, 0, 1, 0];

function score(bits: number[]): number {
    return bits.reduce((total, bit, index) => total + (bit === TARGET[index] ? 1 : 0), 0);
}

/** Brute-force oracle over all 2^8 bit strings. */
function bruteForceBest(): number {
    let best = 0;
    for (let mask = 0; mask < 1 << LENGTH; mask += 1) {
        const bits = Array.from({ length: LENGTH }, (_, index) => (mask >> index) & 1);
        best = Math.max(best, score(bits));
    }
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
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Scatter Search", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(10);
        checkShape(frames);
    });

    it("only shows complete binary rows of length 8", () => {
        for (const frame of collect()) {
            const rows = new Map<number, number[]>();
            for (const entity of frame.entities) {
                const row = entity.metadata["row"] as number;
                const col = entity.metadata["col"] as number;
                expect(entity.type).toBe("cell");
                expect([0, 1]).toContain(entity.value);
                const bits = rows.get(row) ?? [];
                bits[col] = entity.value as number;
                rows.set(row, bits);
            }
            for (const bits of rows.values()) {
                expect(bits).toHaveLength(LENGTH);
                expect(bits.every((bit) => bit === 0 || bit === 1)).toBe(true);
            }
        }
    });

    it("matches a brute-force oracle on the default target", () => {
        const oracle = bruteForceBest();
        const last = collect()[collect().length - 1];
        expect(oracle).toBe(LENGTH);
        expect(last?.meta["bestScore"]).toBe(oracle);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ rounds: 2 }))).toBe(JSON.stringify(collect({ rounds: 2 })));
    });
});
