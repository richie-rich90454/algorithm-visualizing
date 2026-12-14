/**
 * profile-hmm-alignment.test.ts - Exhaustive path oracle, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./profile-hmm-alignment";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every legal path through the profile states and keep the best. */
function brute(consensus: string, sequence: string): number {
    const m = consensus.length;
    const n = sequence.length;
    const match = (k: number, i: number): number =>
        consensus[k - 1] === sequence[i - 1] ? 2 : -1;
    let best = Number.NEGATIVE_INFINITY;
    const walk = (k: number, i: number, kind: "M" | "I" | "D", score: number): void => {
        if (k === m && i === n) {
            best = Math.max(best, score);
            return;
        }
        if (kind === "I") {
            if (i < n) walk(k, i + 1, "I", score - 1);
            if (k < m && i < n) walk(k + 1, i + 1, "M", score + match(k + 1, i + 1));
        } else if (kind === "M") {
            if (i < n) walk(k, i + 1, "I", score - 2);
            if (k < m) walk(k + 1, i, "D", score - 2);
            if (k < m && i < n) walk(k + 1, i + 1, "M", score + match(k + 1, i + 1));
        } else {
            if (k < m) walk(k + 1, i, "D", score - 1);
            if (k < m && i < n) walk(k + 1, i + 1, "M", score + match(k + 1, i + 1));
        }
    };
    walk(0, 0, "I", 0);
    return best;
}

describe("Profile HMM Alignment", () => {
    it("matches exhaustive path enumeration", () => {
        const cases: Array<[string, string]> = [
            ["ACG", "ACGTA"],
            ["ACGT", "ACGTAC"],
            ["ACGT", "AGT"],
            ["ACGT", "TTTT"],
            ["ACGT", "ACGT"],
        ];
        for (const [consensus, sequence] of cases) {
            const frames = collect({ consensus, sequence });
            expect(frames.at(-1)?.meta["best"]).toBe(brute(consensus, sequence));
        }
    });

    it("scores a perfect match as twice the profile length", () => {
        expect(collect({ consensus: "ACGT", sequence: "ACGT" }).at(-1)?.meta["best"]).toBe(8);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(first));
    });
});
