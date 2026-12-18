/** schulze-method.test.ts - Brute-force widest paths, winner set, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./schulze-method";
import type { VisualFrame } from "@/types";

interface Input {
    ballots: number[][];
}

/** Pairwise counts straight from the definition of a ranking. */
function brutePairwise(ballots: number[][], m: number): number[][] {
    const counts = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    for (let d = 0; d < m; d += 1) {
        for (let e = 0; e < m; e += 1) {
            if (d === e) continue;
            counts[d]![e] = ballots.filter((ballot) => {
                const pd = ballot.indexOf(d);
                const pe = ballot.indexOf(e);
                return pd >= 0 && pe >= 0 && pd < pe;
            }).length;
        }
    }
    return counts;
}

/** Enumerate every simple path and take the best weakest link. */
function bruteWidest(strength: number[][], m: number, from: number, to: number): number {
    let best = 0;
    const visit = (node: number, seen: boolean[], weakest: number): void => {
        if (node === to) {
            best = Math.max(best, weakest);
            return;
        }
        for (let next = 0; next < m; next += 1) {
            if (next === node || seen[next]) continue;
            const edge = strength[node]?.[next] ?? 0;
            if (edge === 0) continue;
            seen[next] = true;
            visit(
                next,
                seen,
                Math.min(weakest === Number.POSITIVE_INFINITY ? edge : weakest, edge),
            );
            seen[next] = false;
        }
    };
    const seen = new Array<boolean>(m).fill(false);
    seen[from] = true;
    visit(from, seen, Number.POSITIVE_INFINITY);
    return best;
}

function checkFrames(frames: VisualFrame[], m: number, requireCoverage = true): void {
    expect(frames.length).toBeGreaterThan(5);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(m * m);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        if (requireCoverage) expect(covered.has(line)).toBe(true);
    }
}

describe("Schulze Method", () => {
    it("matches brute-force pairwise counts and widest paths", () => {
        const input = mod.defaultInput as Input;
        const m = Math.max(...input.ballots.flat()) + 1;
        const frames = [...mod.run(input)];
        checkFrames(frames, m);
        const final = frames[frames.length - 1]?.meta;
        const pairwise = brutePairwise(input.ballots, m);
        expect(final?.["pairwise"]).toEqual(pairwise.flat());
        const strength = pairwise.map((row, d) =>
            row.map((value, e) => (d !== e && value > (pairwise[e]?.[d] ?? 0) ? value : 0)),
        );
        const expected = Array.from({ length: m }, (_, i) =>
            Array.from({ length: m }, (_, j) => (i === j ? 0 : bruteWidest(strength, m, i, j))),
        ).flat();
        expect(final?.["beatpath"]).toEqual(expected);
        const winners = Array.from({ length: m }, (_, c) => c).filter((c) =>
            Array.from({ length: m }, (_, x) => x).every(
                (x) => (expected[c * m + x] ?? 0) >= (expected[x * m + c] ?? 0),
            ),
        );
        expect(final?.["winners"]).toEqual(winners);
    });

    it("is a Condorcet method when a candidate beats everyone", () => {
        const ballots = [
            [0, 1, 2],
            [0, 2, 1],
            [1, 2, 0],
            [0, 2, 1],
        ];
        const frames = [...mod.run({ ballots })];
        checkFrames(frames, 3, false);
        const winners = frames[frames.length - 1]?.meta["winners"] as number[];
        expect(winners).toContain(0);
        expect(winners).toEqual([0]);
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
