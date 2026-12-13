/** Independent simulation, card conservation, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./bulgarian-solitaire";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Straightforward simulation used as the oracle. */
function simulate(start: number[]): { final: string; moves: number } {
    let piles = start.filter((pile) => pile > 0).sort((a, b) => b - a);
    const seen = new Set([piles.join(",")]);
    let moves = 0;
    while (moves < 500) {
        const count = piles.length;
        const next = [...piles.map((pile) => pile - 1).filter((pile) => pile > 0), count].sort((a, b) => b - a);
        moves += 1;
        const key = next.join(",");
        const repeated = seen.has(key);
        piles = next;
        seen.add(key);
        if (repeated) break;
    }
    return { final: piles.join(","), moves };
}

function result(start: number[]): { final: string; moves: number } {
    const frames = [...mod.run({ piles: start })];
    const meta = frames[frames.length - 1]?.meta;
    return { final: String(meta?.["piles"] ?? ""), moves: Number(meta?.["moves"] ?? -1) };
}

describe("Bulgarian Solitaire", () => {
    it("matches an independent simulation", () => {
        for (const start of [[6, 4], [3, 2, 1], [5, 4, 3, 2, 1], [8, 7, 6, 5, 4, 3, 2, 1], [2, 2, 2, 2]]) {
            expect(result(start)).toEqual(simulate(start));
        }
    });

    it("reaches the staircase for triangular totals", () => {
        expect(result([6, 4]).final).toBe("4,3,2,1");
        expect(result([8, 7, 6, 5, 4, 3, 2, 1]).final).toBe("8,7,6,5,4,3,2,1");
    });

    it("conserves the number of cards once a position is complete", () => {
        const frames = [...mod.run({ piles: [6, 4] })];
        for (const frame of frames) {
            const sum = frame.entities.reduce((total, entity) => total + Number(entity.value), 0);
            if ((frame.codeLineNumber ?? 0) >= 4) expect(sum).toBe(10);
        }
        const last = frames[frames.length - 1];
        expect(last?.entities.reduce((total, entity) => total + Number(entity.value), 0)).toBe(10);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
