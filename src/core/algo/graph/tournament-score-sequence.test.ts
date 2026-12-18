/**
 * tournament-score-sequence.test.ts - Brute-force tournament oracle, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tournament-score-sequence";
import type { VisualFrame } from "@/types";

/** Every sorted score sequence of a tournament on n vertices, by enumeration. */
function tournamentScoreSequences(n: number): Set<string> {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) pairs.push([i, j]);
    }
    const out = new Set<string>();
    const total = 1 << pairs.length;
    for (let mask = 0; mask < total; mask += 1) {
        const score = new Array<number>(n).fill(0);
        pairs.forEach(([i, j], bit) => {
            if ((mask >> bit) & 1) score[i] = (score[i] as number) + 1;
            else score[j] = (score[j] as number) + 1;
        });
        out.add([...score].sort((a, b) => a - b).join(","));
    }
    return out;
}

function collect(scores: number[]): VisualFrame[] {
    return [...mod.run({ scores })];
}

function verdict(frames: VisualFrame[]): string {
    return String(frames.at(-1)?.meta["verdict"]);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function allSequences(n: number): number[][] {
    const out: number[][] = [];
    const walk = (prefix: number[]): void => {
        if (prefix.length === n) {
            out.push([...prefix]);
            return;
        }
        for (let value = 0; value < n; value += 1) {
            prefix.push(value);
            walk(prefix);
            prefix.pop();
        }
    };
    walk([]);
    return out;
}

describe("Tournament Score Sequence (Landau)", () => {
    it("accepts exactly the sequences that some tournament realizes", () => {
        for (let n = 1; n <= 5; n += 1) {
            const realizable = tournamentScoreSequences(n);
            for (const scores of allSequences(n)) {
                const frames = collect(scores);
                checkFrames(frames);
                const expected = realizable.has([...scores].sort((a, b) => a - b).join(","));
                expect(verdict(frames)).toBe(expected ? "yes" : "no");
            }
        }

        const realizable = tournamentScoreSequences(6);
        const samples: number[][] = [];
        for (const key of realizable) samples.push(key === "" ? [] : key.split(",").map(Number));
        let seed = 12345;
        for (let i = 0; i < 120; i += 1) {
            seed = (1103515245 * seed + 12345) % 2147483648;
            const scores: number[] = [];
            for (let j = 0; j < 6; j += 1) {
                seed = (1103515245 * seed + 12345) % 2147483648;
                scores.push(seed % 6);
            }
            samples.push(scores);
        }
        for (const scores of samples) {
            const frames = collect(scores);
            checkFrames(frames);
            const expected = realizable.has([...scores].sort((a, b) => a - b).join(","));
            expect(verdict(frames)).toBe(expected ? "yes" : "no");
        }
    });

    it("handles out-of-range scores and the empty sequence", () => {
        expect(verdict(collect([5, 1, 1]))).toBe("no");
        expect(verdict(collect([-1, 2, 2]))).toBe("no");
        expect(verdict(collect([]))).toBe("yes");
    });

    it("references every pseudocode line", () => {
        const used = new Set(
            collect((mod.defaultInput as { scores: number[] }).scores).map(
                (frame) => frame.codeLineNumber,
            ),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect([1, 1, 2, 2]).map((frame) => frame.description);
        const second = collect([1, 1, 2, 2]).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
