/** minority-game.test.ts - Brute-force score replay, attendance properties, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { simulateMinorityGame } from "./minority-game";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rounds: number, pseudocodeLength: number): void {
    expect(frames.length).toBe(rounds * 5 + 3);
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(rounds);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudocodeLength);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(
        Array.from({ length: pseudocodeLength }, (_, i) => i),
    );
}

describe("Minority Game", () => {
    it("replays scores by brute force from the recorded rounds", () => {
        const result = simulateMinorityGame(9, 2, 3, 15, 12345);
        const agents = result.strategies.length;
        const strategies = result.strategies[0]!.length;
        for (let agent = 0; agent < agents; agent += 1) {
            for (let strategy = 0; strategy < strategies; strategy += 1) {
                let expected = 0;
                for (const entry of result.rounds) {
                    const predicted = result.strategies[agent]![strategy]![entry.history]!;
                    expected += predicted === entry.minority ? 1 : -1;
                }
                expect(result.scores[agent]![strategy]).toBe(expected);
            }
        }
    });

    it("keeps attendance and history consistent every round", () => {
        const memory = 3;
        const result = simulateMinorityGame(11, 3, memory, 20, 7);
        const mask = 2 ** memory - 1;
        let history = 0;
        for (const entry of result.rounds) {
            expect(entry.history).toBe(history);
            expect(entry.attendance).toBe(entry.actions.reduce((a, b) => a + b, 0));
            const agents = entry.actions.length;
            const minority = entry.attendance * 2 <= agents ? 1 : 0;
            expect(entry.minority).toBe(minority);
            expect(entry.attendance).toBeGreaterThanOrEqual(0);
            expect(entry.attendance).toBeLessThanOrEqual(agents);
            history = ((history << 1) | minority) & mask;
        }
        expect(result.meanAttendance).toBeGreaterThanOrEqual(0);
        expect(result.meanAttendance).toBeLessThanOrEqual(11);
        expect(result.volatility).toBeGreaterThanOrEqual(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as { rounds: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.rounds, mod.pseudocode?.length ?? 0);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["done"]).toBe(true);
        expect(Number(final?.["volatility"])).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic for a fixed seed and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        const a = simulateMinorityGame(9, 2, 3, 12, 12345);
        const b = simulateMinorityGame(9, 2, 3, 12, 12345);
        expect(a.rounds.map((r) => r.attendance)).toEqual(b.rounds.map((r) => r.attendance));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
