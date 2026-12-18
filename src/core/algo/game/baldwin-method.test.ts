/**
 * baldwin-method.test.ts - Independent iterated-Borda oracle, Borda point
 * conservation, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./baldwin-method";
import type { VisualFrame } from "@/types";

interface BaldwinInput {
    rankings: number[][];
}

function checkFrames(frames: VisualFrame[], candidates: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(candidates);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent iterated Borda elimination on plain maps. */
function oracle(rankings: number[][], candidates: number) {
    const alive = new Map<number, boolean>();
    for (let candidate = 0; candidate < candidates; candidate += 1) alive.set(candidate, true);
    const elimination: number[] = [];
    const count = () => {
        const scores = new Map<number, number>();
        for (const candidate of alive.keys()) scores.set(candidate, 0);
        for (const ballot of rankings) {
            const order = ballot.filter(
                (candidate, position) =>
                    alive.get(candidate) && ballot.indexOf(candidate) === position,
            );
            order.forEach((candidate, position) => {
                scores.set(candidate, (scores.get(candidate) ?? 0) + order.length - 1 - position);
            });
        }
        return scores;
    };
    while ([...alive.values()].filter(Boolean).length > 1) {
        const scores = count();
        let worst = -1;
        let worstScore = Number.POSITIVE_INFINITY;
        for (const [candidate, score] of scores) {
            if (score < worstScore) {
                worstScore = score;
                worst = candidate;
            }
        }
        alive.delete(worst);
        elimination.push(worst);
    }
    return { elimination, winner: [...alive.keys()][0] ?? -1 };
}

describe("BaldwinMethod", () => {
    it("matches the independent oracle on the default ballots", () => {
        const input = mod.defaultInput as BaldwinInput;
        const frames = [...mod.run(input)];
        const candidates = Math.max(...input.rankings.flat()) + 1;
        checkFrames(frames, candidates);
        const expected = oracle(input.rankings, candidates);
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        expect(meta["eliminated"]).toEqual(expected.elimination);
        expect(meta["winner"]).toBe(expected.winner);
    });

    it("matches the oracle on a cyclic profile", () => {
        const rankings = [
            [0, 1, 2],
            [1, 2, 0],
            [2, 0, 1],
        ];
        const frames = [...mod.run({ rankings })];
        checkFrames(frames, 3);
        const expected = oracle(rankings, 3);
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        expect(meta["eliminated"]).toEqual(expected.elimination);
        expect(meta["winner"]).toBe(expected.winner);
    });

    it("conserves Borda points among the survivors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const voters = (mod.defaultInput as BaldwinInput).rankings.length;
        for (const frame of frames) {
            if (frame.codeLineNumber !== 5) continue;
            const survivors = frame.meta["survivors"] as number[];
            const scores = frame.meta["scores"] as number[];
            const total = survivors.reduce((sum, candidate) => sum + (scores[candidate] ?? 0), 0);
            const s = survivors.length;
            expect(total).toBe((voters * s * (s - 1)) / 2);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
