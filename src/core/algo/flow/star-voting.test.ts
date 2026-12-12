/**
 * star-voting.test.ts - Independent STAR tally, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./star-voting";

interface Oracle {
    winner: string;
    totals: Record<string, number>;
    runoff: [number, number];
}

/** Straightforward reimplementation of STAR used as the oracle. */
function oracle(candidates: string[], ballots: number[][]): Oracle {
    const totals: Record<string, number> = {};
    candidates.forEach((name, index) => {
        totals[name] = ballots.reduce((sum, row) => sum + (row[index] ?? 0), 0);
    });
    const ranking = candidates
        .map((name, index) => ({ name, index, score: totals[name] ?? 0 }))
        .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
    const first = ranking[0];
    const second = ranking[1];
    const runoff: [number, number] = [0, 0];
    if (!first) {
        return { winner: "none", totals, runoff };
    }
    if (!second) {
        return { winner: first.name, totals, runoff };
    }
    for (const row of ballots) {
        const a = row[first.index] ?? 0;
        const b = row[second.index] ?? 0;
        if (a > b) {
            runoff[0] += 1;
        } else if (b > a) {
            runoff[1] += 1;
        }
    }
    return { winner: runoff[0] >= runoff[1] ? first.name : second.name, totals, runoff };
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("STAR Voting", () => {
    it("matches the independent oracle on the default input", () => {
        const input = mod.defaultInput as { candidates: string[]; ballots: number[][] };
        const expected = oracle(input.candidates, input.ballots);
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta["winner"]).toBe(expected.winner);
        expect(last?.meta["totals"]).toEqual(expected.totals);
        expect(last?.meta["runoff"]).toEqual(expected.runoff);
    });

    it("matches the oracle on random ballots", () => {
        const random = seeded(424242);
        const candidates = ["P", "Q", "R", "S"];
        for (let trial = 0; trial < 30; trial += 1) {
            const ballots = Array.from({ length: 1 + Math.floor(random() * 7) }, () =>
                candidates.map(() => Math.floor(random() * 6)),
            );
            const expected = oracle(candidates, ballots);
            const frames = [...mod.run({ candidates, ballots })];
            const last = frames[frames.length - 1];
            expect(last?.meta["winner"], `trial ${trial}`).toBe(expected.winner);
            expect(last?.meta["totals"], `trial ${trial}`).toEqual(expected.totals);
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
