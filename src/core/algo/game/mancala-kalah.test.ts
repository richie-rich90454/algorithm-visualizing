/** mancala-kalah.test.ts - Stone conservation, termination, winner, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./mancala-kalah";
import type { VisualFrame } from "@/types";

interface Input {
    pitsPerPlayer: number;
    stonesPerPit: number;
    maxMoves: number;
}

function checkFrames(frames: VisualFrame[], p: number, total: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(p + 1);
        expect(frame.entities.length).toBe(2 * (p + 1));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const pits = frame.meta["pits"] as number[];
        const stores = frame.meta["stores"] as number[];
        const hand = Number(frame.meta["hand"] ?? 0);
        expect(pits.every((v) => v >= 0)).toBe(true);
        expect(stores.every((v) => v >= 0)).toBe(true);
        expect(pits.reduce((s, v) => s + v, 0) + stores.reduce((s, v) => s + v, 0) + hand).toBe(
            total,
        );
    });
}

describe("Kalah", () => {
    const input = mod.defaultInput as Input;
    const total = 2 * input.pitsPerPlayer * input.stonesPerPit;

    it("conserves stones and ends the game with a consistent winner", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames, input.pitsPerPlayer, total);
        const final = frames.at(-1)!;
        expect(final.meta["gameOver"]).toBe(true);
        const stores = final.meta["stores"] as number[];
        const winner = final.meta["winner"] as number;
        expect(winner).toBe(
            stores[0] === stores[1] ? -1 : (stores[0] ?? 0) > (stores[1] ?? 0) ? 0 : 1,
        );
        expect((final.meta["pits"] as number[]).every((v) => v === 0)).toBe(true);
    });

    it("handles a tiny board", () => {
        const frames = [...mod.run({ pitsPerPlayer: 2, stonesPerPit: 1, maxMoves: 50 })];
        checkFrames(frames, 2, 4);
        expect(frames.at(-1)?.meta["gameOver"]).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run(input)].map((f) => f.entities.map((e) => e.label).join("|"));
        const b = [...mod.run(input)].map((f) => f.entities.map((e) => e.label).join("|"));
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
