import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./aztec-diamond-domino-tiling";

function inDiamond(row: number, col: number, n: number): boolean {
    return Math.abs(2 * col + 1 - 2 * n) + Math.abs(2 * row + 1 - 2 * n) <= 2 * n;
}

/** Independent oracle: recursive perfect matching, cell by cell. */
function oracle(n: number): number {
    const width = 2 * n;
    const height = 2 * n;
    const covered = new Set<string>();
    const key = (row: number, col: number): string => `${row},${col}`;

    const count = (row: number, col: number): number => {
        if (row === height) return 1;
        if (col === width) return count(row + 1, 0);
        if (!inDiamond(row, col, n)) return count(row, col + 1);
        if (covered.has(key(row, col))) return count(row, col + 1);

        covered.add(key(row, col));
        let total = 0;
        if (col + 1 < width && inDiamond(row, col + 1, n) && !covered.has(key(row, col + 1))) {
            covered.add(key(row, col + 1));
            total += count(row, col + 2);
            covered.delete(key(row, col + 1));
        }
        if (row + 1 < height && inDiamond(row + 1, col, n) && !covered.has(key(row + 1, col))) {
            covered.add(key(row + 1, col));
            total += count(row, col + 1);
            covered.delete(key(row + 1, col));
        }
        covered.delete(key(row, col));
        return total;
    };

    return count(0, 0);
}

function collect(order = 3): VisualFrame[] {
    return Array.from(mod.run({ order }));
}

describe("AztecDiamondDominoTiling", () => {
    it("matches a recursive matching oracle and the closed form", () => {
        for (const n of [1, 2, 3]) {
            const frames = Array.from(mod.run({ order: n }));
            const last = frames[frames.length - 1];
            expect(last?.meta["answer"]).toBe(oracle(n));
            expect(last?.meta["answer"]).toBe(2 ** ((n * (n + 1)) / 2));
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
