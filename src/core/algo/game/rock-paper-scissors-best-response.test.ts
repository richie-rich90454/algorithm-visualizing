/** rock-paper-scissors-best-response.test.ts - Independent move oracle, cycle period, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rock-paper-scissors-best-response";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent simulator with an explicit "what beats what" table. */
function reference(
    rounds: number,
    startA: string,
    startB: string,
): {
    moves: Array<[string, string]>;
    countA: Record<string, number>;
    countB: Record<string, number>;
    period: number;
} {
    const counter: Record<string, string> = { rock: "paper", paper: "scissors", scissors: "rock" };
    let a = startA;
    let b = startB;
    const moves: Array<[string, string]> = [];
    const countA: Record<string, number> = { rock: 0, paper: 0, scissors: 0 };
    const countB: Record<string, number> = { rock: 0, paper: 0, scissors: 0 };
    const seen = new Map<string, number>([[`${a},${b}`, 0]]);
    let period = 0;
    for (let round = 1; round <= rounds; round += 1) {
        const nextA = counter[b] as string;
        const nextB = counter[a] as string;
        a = nextA;
        b = nextB;
        moves.push([a, b]);
        countA[a] = (countA[a] ?? 0) + 1;
        countB[b] = (countB[b] ?? 0) + 1;
        const key = `${a},${b}`;
        if (period === 0 && seen.has(key)) period = round - (seen.get(key) as number);
        if (!seen.has(key)) seen.set(key, round);
    }
    return { moves, countA, countB, period };
}

describe("Rock-Paper-Scissors Best Response", () => {
    it("matches the independent simulator and detects a six-round cycle", () => {
        const task = mod.defaultInput as { rounds: number; startA: string; startB: string };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(task.rounds, task.startA, task.startB);
        const finalMeta = frames[frames.length - 1]?.meta;
        const countA = [0, 0, 0];
        const countB = [0, 0, 0];
        for (const [move, count] of Object.entries(expected.countA)) {
            countA[["rock", "paper", "scissors"].indexOf(move)] = count;
        }
        for (const [move, count] of Object.entries(expected.countB)) {
            countB[["rock", "paper", "scissors"].indexOf(move)] = count;
        }
        expect(finalMeta?.["countA"]).toEqual(countA);
        expect(finalMeta?.["countB"]).toEqual(countB);
        expect(finalMeta?.["period"]).toBe(expected.period);
        expect(expected.period).toBe(6);
    });

    it("plays the independent move sequence round by round", () => {
        const task = mod.defaultInput as { rounds: number; startA: string; startB: string };
        const frames = [...mod.run(mod.defaultInput)];
        const plays = frames
            .filter(
                (frame) =>
                    typeof frame.meta["round"] === "number" &&
                    typeof frame.meta["aMove"] === "string",
            )
            .map(
                (frame) =>
                    [String(frame.meta["aMove"]), String(frame.meta["bMove"])] as [string, string],
            );
        expect(plays).toEqual(reference(task.rounds, task.startA, task.startB).moves);
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
