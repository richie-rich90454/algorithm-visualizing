/**
 * hp-lattice-protein-folding.test.ts - Brute-force self-avoiding-walk oracle,
 * fold validity, contact recount, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hp-lattice-protein-folding";
import type { VisualFrame } from "@/types";

interface Input {
    sequence: string;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

const STEPS: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

function contactCount(sequence: string, coords: Array<[number, number]>): number {
    let count = 0;
    for (let i = 0; i < sequence.length; i += 1) {
        for (let j = i + 2; j < sequence.length; j += 1) {
            if (sequence[i] !== "H" || sequence[j] !== "H") continue;
            const [ax, ay] = coords[i] as [number, number];
            const [bx, by] = coords[j] as [number, number];
            if (Math.abs(ax - bx) + Math.abs(ay - by) === 1) count += 1;
        }
    }
    return count;
}

/** Exhaustive enumeration of every self-avoiding walk, independent of the module. */
function bruteForceMaxContacts(sequence: string): number {
    const n = sequence.length;
    const coords: Array<[number, number]> = [[0, 0]];
    const used = new Set<string>(["0,0"]);
    let best = -1;
    const walk = (k: number, last: number): void => {
        if (k === n) {
            best = Math.max(best, contactCount(sequence, coords));
            return;
        }
        const directions = k === 1 ? [0, 1, 2, 3] : [last, (last + 1) % 4, (last + 3) % 4];
        for (const direction of directions) {
            const [dx, dy] = STEPS[direction] as [number, number];
            const [px, py] = coords[k - 1] as [number, number];
            const next: [number, number] = [px + dx, py + dy];
            const key = `${next[0]},${next[1]}`;
            if (used.has(key)) continue;
            used.add(key);
            coords.push(next);
            walk(k + 1, direction);
            coords.pop();
            used.delete(key);
        }
    };
    walk(1, 0);
    return best;
}

function parseFold(entries: string[]): Array<[number, number]> {
    return entries.map((entry) => {
        const [x, y] = entry.split(",").map(Number);
        return [x as number, y as number];
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("HP Lattice Protein Folding", () => {
    const input = mod.defaultInput as Input;

    it("finds the optimal contact count of an exhaustive walk enumeration", () => {
        const final = collect(input).at(-1)!;
        const best = Number(final.meta["bestContacts"]);
        expect(best).toBe(bruteForceMaxContacts(input.sequence));
        expect(final.meta["exhausted"]).toBe(false);
    });

    it("returns a valid self-avoiding fold whose recounted contacts match", () => {
        const final = collect(input).at(-1)!;
        const fold = parseFold(final.meta["bestFold"] as string[]);
        expect(fold).toHaveLength(input.sequence.length);
        expect(new Set(fold.map(([x, y]) => `${x},${y}`)).size).toBe(fold.length);
        for (let i = 1; i < fold.length; i += 1) {
            const [ax, ay] = fold[i - 1] as [number, number];
            const [bx, by] = fold[i] as [number, number];
            expect(Math.abs(ax - bx) + Math.abs(ay - by)).toBe(1);
        }
        expect(contactCount(input.sequence, fold)).toBe(Number(final.meta["bestContacts"]));
    });

    it("handles edge sequences: no H residues and a straight-only chain", () => {
        const allPolar = collect({ sequence: "PPPP" }).at(-1)!;
        expect(allPolar.meta["bestContacts"]).toBe(0);
        const twoHydrophobic = collect({ sequence: "HH" }).at(-1)!;
        expect(twoHydrophobic.meta["bestContacts"]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        checkFrames(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
