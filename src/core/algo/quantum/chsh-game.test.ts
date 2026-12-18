/** chsh-game.test.ts - Classical brute force, Tsirelson bound, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./chsh-game";
import type { VisualFrame } from "@/types";

function classicalBest(): number {
    let best = 0;
    for (let alice = 0; alice < 4; alice += 1) {
        for (let bob = 0; bob < 4; bob += 1) {
            let wins = 0;
            for (let x = 0; x < 2; x += 1) {
                for (let y = 0; y < 2; y += 1) {
                    const answer = ((alice >> x) & 1) ^ ((bob >> y) & 1);
                    if (answer === (x & y)) wins += 1;
                }
            }
            best = Math.max(best, wins / 4);
        }
    }
    return best;
}

function quantumWin(x: number, y: number): number {
    const difference = (x === 0 ? 0 : Math.PI / 4) - (y === 0 ? Math.PI / 8 : -Math.PI / 8);
    return (x & y) === 1 ? Math.sin(difference) ** 2 : Math.cos(difference) ** 2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(5 * 6);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(30);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("chsh-game", () => {
    it("matches the brute-force classical maximum of three quarters", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(classicalBest()).toBe(0.75);
        expect(Number(frames[0]!.meta["classicalBest"])).toBe(0.75);
    });

    it("computes each quantum probability from the measurement angles", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const quantum = final.meta["quantum"] as number[];
        expect(quantum.length).toBe(4);
        for (let row = 0; row < 4; row += 1) {
            const x = row >> 1;
            const y = row & 1;
            expect(quantum[row]).toBeCloseTo(quantumWin(x, y), 12);
            expect(quantum[row]!).toBeGreaterThanOrEqual(0);
            expect(quantum[row]!).toBeLessThanOrEqual(1);
        }
    });

    it("reaches cos^2(pi/8) and obeys the Tsirelson bound", () => {
        const final = [...mod.run(mod.defaultInput)].pop()!;
        const expected = Math.cos(Math.PI / 8) ** 2;
        expect(expected).toBeCloseTo((2 + Math.SQRT2) / 4, 12);
        expect(Number(final.meta["average"])).toBeCloseTo(expected, 12);
        expect(Number(final.meta["average"])).toBeGreaterThan(0.75);
        expect(Number(final.meta["average"])).toBeLessThanOrEqual(
            Number(final.meta["bound"]) + 1e-12,
        );
    });

    it("references every pseudocode line across the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
