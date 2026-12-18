/**
 * bravyi-kitaev-transformation.test.ts - Independent path computation, parity
 * identity, GF(2) invertibility, weight bound, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bravyi-kitaev-transformation";

function referenceSets(modes: number, target: number): { parity: number[]; update: number[] } {
    const parity: number[] = [];
    for (let k = target - 1; k > 0; k -= k & -k) parity.push(k);
    const update: number[] = [];
    for (let k = target; k <= modes; k += k & -k) update.push(k);
    return { parity, update };
}

function covers(node: number, mode: number): boolean {
    return mode >= node - (node & -node) + 1 && mode <= node;
}

/** Rank of the node-by-mode incidence matrix over GF(2). */
function rankOverGF2(modes: number): number {
    const rows = Array.from({ length: modes }, () => new Array<number>(modes).fill(0));
    for (let node = 1; node <= modes; node += 1) {
        for (let mode = 1; mode <= modes; mode += 1) {
            rows[node - 1]![mode - 1] = covers(node, mode) ? 1 : 0;
        }
    }
    let rank = 0;
    for (let col = 0; col < modes; col += 1) {
        let pivot = -1;
        for (let row = rank; row < modes; row += 1) {
            if (rows[row]![col] === 1) {
                pivot = row;
                break;
            }
        }
        if (pivot === -1) continue;
        [rows[rank], rows[pivot]] = [rows[pivot]!, rows[rank]!];
        for (let row = 0; row < modes; row += 1) {
            if (row !== rank && rows[row]![col] === 1) {
                for (let k = 0; k < modes; k += 1) rows[row]![k]! ^= rows[rank]![k]!;
            }
        }
        rank += 1;
    }
    return rank;
}

function checkFrames(frames: VisualFrame[], modes: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(modes * modes);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(
            frame.entities.every(
                (e) =>
                    typeof e.metadata["row"] === "number" && typeof e.metadata["col"] === "number",
            ),
        ).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Bravyi-Kitaev transformation", () => {
    it("computes the parity and update sets like the reference paths", () => {
        for (const modes of [4, 8, 16]) {
            for (const target of [1, 2, 5, modes]) {
                if (target > modes) continue;
                const frames = [...mod.run({ modes, target })];
                checkFrames(frames, modes);
                const final = frames[frames.length - 1]!.meta;
                const expected = referenceSets(modes, target);
                expect(final["paritySet"]).toEqual(expected.parity);
                expect(final["updateSet"]).toEqual(expected.update);
                expect(final["bkWeight"]).toBe(expected.parity.length + expected.update.length);
                expect(final["jwWeight"]).toBe(target);
            }
        }
    });

    it("satisfies the parity identity for many occupations", () => {
        let seed = 7;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const modes = 8;
            const target = 1 + (next() % modes);
            const occupation = Array.from({ length: modes }, () => next() % 2);
            const frames = [...mod.run({ modes, target, occupation })];
            const final = frames[frames.length - 1]!.meta;
            expect(final["paritySum"]).toBe(final["prefixParity"]);
            const paritySet = final["paritySet"] as number[];
            const direct =
                paritySet.reduce((sum, node) => {
                    let inside = 0;
                    for (let mode = 1; mode <= modes; mode += 1)
                        if (covers(node, mode)) inside += occupation[mode - 1]!;
                    return sum + (inside % 2);
                }, 0) % 2;
            expect(direct).toBe(final["paritySum"]);
        }
    });

    it("shows the tree transform is invertible and the weights are logarithmic", () => {
        for (const modes of [4, 8, 16]) expect(rankOverGF2(modes)).toBe(modes);
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        expect(final["bkWeight"]).toBeLessThan(final["jwWeight"] as number);
        expect(final["bkWeight"]).toBeLessThanOrEqual(2 * Math.ceil(Math.log2(8)) + 2);
    });

    it("references every pseudocode line during the default run", () => {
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
