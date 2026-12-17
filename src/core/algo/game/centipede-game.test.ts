/**
 * centipede-game.test.ts - Brute-force game-tree minimax, per-node best
 * response, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./centipede-game";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBe(length * 3 + 2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(length);
        expect(frame.meta["cols"]).toBe(7);
        expect(frame.entities.length).toBe(length * 7);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Brute-force minimax over the game tree, with no memoization. */
function minimax(length: number, d: number): [number, number] {
    const player = d % 2;
    const pot = 2 * 3 ** d;
    const take: [number, number] = player === 0 ? [pot, pot / 2] : [pot / 2, pot];
    if (d === length - 1) return take;
    const pass = minimax(length, d + 1);
    return (pass[player] as number) > (take[player] as number) ? pass : take;
}

/** Brute-force optimal action at each node from the minimax values. */
function referenceActions(length: number): string[] {
    return Array.from({ length }, (_, d) => {
        if (d === length - 1) return "take";
        const player = d % 2;
        const pot = 2 * 3 ** d;
        const take = player === 0 ? pot : pot / 2;
        const pass = minimax(length, d + 1)[player] as number;
        return pass > take ? "pass" : "take";
    });
}

describe("Centipede game", () => {
    it("matches brute-force minimax at the root and at every node", () => {
        for (const length of [1, 2, 3, 6, 8]) {
            const frames = [...mod.run({ length })];
            checkFrames(frames, length);
            const final = frames[frames.length - 1]!.meta;
            expect(final["rootValue"]).toEqual(minimax(length, 0));
            expect(final["actions"]).toEqual(referenceActions(length));
            const values = final["values"] as number[];
            for (let d = 0; d < length; d += 1) {
                const player = d % 2;
                expect(values[d]).toBeCloseTo(minimax(length, d)[player] as number, 12);
            }
        }
    });

    it("records only best responses", () => {
        const length = 6;
        const frames = [...mod.run({ length })];
        const final = frames[frames.length - 1]!.meta;
        const actions = final["actions"] as string[];
        const takePayoffs = final["takePayoffs"] as number[];
        const passPayoffs = (final["passPayoffs"] as Array<number | null>);
        for (let d = 0; d < length - 1; d += 1) {
            const take = takePayoffs[d] as number;
            const pass = passPayoffs[d] as number;
            if (actions[d] === "take") expect(take).toBeGreaterThanOrEqual(pass);
            else expect(pass).toBeGreaterThan(take);
        }
        expect(actions[length - 1]).toBe("take");
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
