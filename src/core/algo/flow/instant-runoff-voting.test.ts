/**
 * instant-runoff-voting.test.ts – Independent IRV oracle, frame shape,
 * termination, and determinism checks.
 */

import { describe, expect, it } from "vitest";
import irv from "./instant-runoff-voting";

function collect(input: unknown) {
    return [...irv.run(input)];
}

/** Independent round-by-round implementation used as an oracle. */
function oracle(candidates: string[], ballots: string[][]): string | null {
    const alive = new Set(candidates);
    for (;;) {
        const counts = new Map<string, number>(candidates.map((c) => [c, 0]));
        for (const ballot of ballots) {
            const top = ballot.find((c) => alive.has(c));
            if (top !== undefined) {
                counts.set(top, (counts.get(top) ?? 0) + 1);
            }
        }
        const active = candidates.filter((c) => alive.has(c));
        if (active.length <= 1) {
            return active[0] ?? null;
        }
        const total = active.reduce((sum, c) => sum + (counts.get(c) ?? 0), 0);
        for (const c of active) {
            if (total > 0 && (counts.get(c) ?? 0) * 2 > total) {
                return c;
            }
        }
        let loser = active[0] as string;
        for (const c of active) {
            if ((counts.get(c) ?? 0) < (counts.get(loser) ?? 0)) {
                loser = c;
            }
        }
        alive.delete(loser);
    }
}

describe("InstantRunoffVoting", () => {
    it("matches an independent IRV oracle", () => {
        const input = irv.defaultInput as { candidates: string[]; ballots: string[][] };
        const last = collect(input).at(-1);
        expect(last?.meta.winner).toBe(oracle(input.candidates, input.ballots));
    });

    it("agrees with the oracle on randomized ballots", () => {
        const candidates = ["A", "B", "C"];
        for (let seed = 1; seed <= 25; seed += 1) {
            const ballots: string[][] = [];
            for (let b = 0; b < 9; b += 1) {
                const shift = (seed + b) % candidates.length;
                const order = [...candidates.slice(shift), ...candidates.slice(0, shift)];
                ballots.push(order);
            }
            const last = collect({ candidates, ballots }).at(-1);
            expect(last?.meta.winner).toBe(oracle(candidates, ballots));
        }
    });

    it("emits well-formed frames that cover the pseudocode", () => {
        const frames = collect(irv.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lineCount = irv.pseudocode?.length ?? 0;
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(4);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(irv.defaultInput);
        const second = collect(irv.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.at(-1)?.description).toContain("Done");
    });
});
