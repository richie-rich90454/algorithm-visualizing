/**
 * mastermind-minimax-solver.test.ts - Independent feedback, candidate
 * consistency, minimax optimality, five-turn bound, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mastermind-minimax-solver";
import type { VisualFrame } from "@/types";

const LENGTH = 4;
const COLORS = 6;

function decode(index: number): number[] {
    const code: number[] = [];
    let value = index;
    for (let position = 0; position < LENGTH; position += 1) {
        code.push(value % COLORS);
        value = Math.floor(value / COLORS);
    }
    return code;
}

/** Independent peg count written with explicit color maps. */
function feedback(guess: number[], secret: number[]): number {
    const guessColors = new Map<number, number>();
    const secretColors = new Map<number, number>();
    let black = 0;
    for (let i = 0; i < LENGTH; i += 1) {
        if (guess[i] === secret[i]) black += 1;
        else {
            guessColors.set(guess[i]!, (guessColors.get(guess[i]!) ?? 0) + 1);
            secretColors.set(secret[i]!, (secretColors.get(secret[i]!) ?? 0) + 1);
        }
    }
    let white = 0;
    for (const [color, count] of guessColors)
        white += Math.min(count, secretColors.get(color) ?? 0);
    return black * (LENGTH + 1) + white;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(2 * (LENGTH + 1) ** 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Mastermind minimax solver", () => {
    it("solves many secrets within the classic five-turn bound", () => {
        const secrets = [
            [1, 2, 3, 4],
            [0, 0, 0, 0],
            [5, 4, 3, 2],
            [2, 5, 1, 3],
        ];
        for (const secret of secrets) {
            const frames = [...mod.run({ secret, maxTurns: 8 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!.meta;
            expect(final["solved"]).toBe(true);
            expect(Number(final["turn"])).toBeLessThanOrEqual(5);
        }
    });

    it("keeps exactly the candidates consistent with the observed feedback", () => {
        const secret = [1, 2, 3, 4];
        const frames = [...mod.run({ secret, maxTurns: 8 })];
        let candidates = Array.from({ length: COLORS ** LENGTH }, (_, index) => index);
        const secretIndex = 1 + 2 * 6 + 3 * 36 + 4 * 216;
        for (const frame of frames) {
            if (frame.meta["phase"] !== "filter") continue;
            const guess = frame.meta["guess"] as number[];
            const actual = Number(frame.meta["actual"]);
            candidates = candidates.filter(
                (candidate) => feedback(guess, decode(candidate)) === actual,
            );
            expect(candidates.length).toBe(Number(frame.meta["candidates"]));
            expect(candidates).toContain(secretIndex);
        }
    });

    it("chooses a guess whose worst case is minimal", () => {
        const frames = [...mod.run({ secret: [1, 2, 3, 4], maxTurns: 8 })];
        let candidates = Array.from({ length: COLORS ** LENGTH }, (_, index) => index);
        let checked = 0;
        for (let index = 0; index < frames.length && checked < 2; index += 1) {
            const frame = frames[index]!;
            if (frame.meta["phase"] !== "choose") continue;
            const guess = frame.meta["guess"] as number[];
            const counts = new Map<number, number>();
            for (const candidate of candidates) {
                const pattern = feedback(guess, decode(candidate));
                counts.set(pattern, (counts.get(pattern) ?? 0) + 1);
            }
            const chosenWorst = Math.max(...counts.values());
            expect(chosenWorst).toBe(Number(frame.meta["worstCase"]));

            let bestWorst = Number.POSITIVE_INFINITY;
            for (let candidateGuess = 0; candidateGuess < COLORS ** LENGTH; candidateGuess += 1) {
                const guessCode = decode(candidateGuess);
                const partition = new Map<number, number>();
                let worst = 0;
                for (const candidate of candidates) {
                    const pattern = feedback(guessCode, decode(candidate));
                    const next = (partition.get(pattern) ?? 0) + 1;
                    partition.set(pattern, next);
                    if (next > worst) worst = next;
                }
                bestWorst = Math.min(bestWorst, worst);
            }
            expect(chosenWorst).toBe(bestWorst);
            checked += 1;

            const actual = feedback(guess, [1, 2, 3, 4]);
            candidates = candidates.filter(
                (candidate) => feedback(guess, decode(candidate)) === actual,
            );
        }
        expect(checked).toBe(2);
    });

    it("is deterministic and references every pseudocode line", () => {
        const input = { secret: [1, 2, 3, 4], maxTurns: 8 };
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        const referenced = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
