/** Independent subset-enumeration oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./polyomino-enumeration";
import type { VisualFrame } from "@/types";

type Cell = [number, number];

function key(cells: Cell[]): string {
    const minRow = Math.min(...cells.map(([row]) => row));
    const minCol = Math.min(...cells.map(([, col]) => col));
    return cells
        .map(([row, col]) => [row - minRow, col - minCol] as Cell)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map(([row, col]) => `${row},${col}`)
        .join(";");
}

function connected(cells: Cell[]): boolean {
    const occupied = new Set(cells.map(([row, col]) => `${row},${col}`));
    const start = cells[0] as Cell;
    const seen = new Set<string>([`${start[0]},${start[1]}`]);
    const stack: Cell[] = [start];
    while (stack.length > 0) {
        const [row, col] = stack.pop() as Cell;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Cell[]) {
            const k = `${row + dr},${col + dc}`;
            if (occupied.has(k) && !seen.has(k)) {
                seen.add(k);
                stack.push([row + dr, col + dc]);
            }
        }
    }
    return seen.size === occupied.size;
}

/** Count fixed polyominoes of size n by testing every n-cell subset of an n x n box. */
function brute(n: number): number {
    const grid: Cell[] = [];
    for (let row = 0; row < n; row += 1) for (let col = 0; col < n; col += 1) grid.push([row, col]);
    const found = new Set<string>();
    const choose = (start: number, chosen: Cell[]): void => {
        if (chosen.length === n) {
            if (connected(chosen)) found.add(key(chosen));
            return;
        }
        for (let index = start; index < grid.length; index += 1) choose(index + 1, [...chosen, grid[index] as Cell]);
    };
    choose(0, []);
    return found.size;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Polyomino Enumeration", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("matches the subset-enumeration oracle", () => {
        for (let n = 1; n <= 5; n += 1) {
            const list = frames({ n });
            expect(list[list.length - 1]?.meta["count"]).toBe(brute(n));
        }
    });

    it("matches the known fixed-polyomino counts", () => {
        const known = [1, 2, 6, 19, 63, 216];
        for (let n = 1; n <= 6; n += 1) {
            const list = frames({ n });
            expect(list[list.length - 1]?.meta["count"]).toBe(known[n - 1]);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
