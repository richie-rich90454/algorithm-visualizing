import { describe, expect, it } from "vitest";
import mod from "./wang-tiling-solver";

const TILES = [
    { n: 0, e: 1, s: 1, w: 0 },
    { n: 0, e: 0, s: 0, w: 1 },
    { n: 1, e: 0, s: 0, w: 0 },
    { n: 0, e: 0, s: 1, w: 0 },
    { n: 0, e: 0, s: 0, w: 0 },
];
const ROWS = 3;
const COLS = 3;
const BORDER = 0;

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent exhaustive enumeration of every valid tiling. */
function bruteForceSolutions(): number[][][] {
    const solutions: number[][][] = [];
    const grid: number[][] = Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(-1));

    const fits = (r: number, c: number, tile: (typeof TILES)[number]): boolean => {
        const north = r === 0 ? BORDER : TILES[grid[r - 1]?.[c] ?? 0]?.s;
        const west = c === 0 ? BORDER : TILES[grid[r]?.[c - 1] ?? 0]?.e;
        const south = r === ROWS - 1 ? BORDER : TILES[grid[r + 1]?.[c] ?? 0]?.n;
        const east = c === COLS - 1 ? BORDER : TILES[grid[r]?.[c + 1] ?? 0]?.w;
        const southFilled = r === ROWS - 1 || (grid[r + 1]?.[c] ?? -1) >= 0;
        const eastFilled = c === COLS - 1 || (grid[r]?.[c + 1] ?? -1) >= 0;
        return (
            tile.n === north &&
            tile.w === west &&
            (!southFilled || tile.s === south) &&
            (!eastFilled || tile.e === east)
        );
    };

    const place = (position: number): void => {
        if (position === ROWS * COLS) {
            solutions.push(grid.map((row) => [...row]));
            return;
        }
        const r = Math.floor(position / COLS);
        const c = position % COLS;
        TILES.forEach((tile, index) => {
            if (!fits(r, c, tile)) {
                return;
            }
            const row = grid[r];
            if (!row) {
                return;
            }
            row[c] = index;
            place(position + 1);
            row[c] = -1;
        });
    };

    place(0);
    return solutions;
}

describe("WangTilingSolver", () => {
    it("returns a tiling the exhaustive oracle also accepts", () => {
        const solutions = bruteForceSolutions();
        expect(solutions.length).toBeGreaterThan(0);
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1];
        const grid: number[][] = [];
        for (const entity of final?.entities ?? []) {
            const row = Number(entity.metadata.row);
            const col = Number(entity.metadata.col);
            grid[row] ??= [];
            grid[row][col] = Number(entity.value);
        }
        expect(solutions.some((candidate) => JSON.stringify(candidate) === JSON.stringify(grid))).toBe(true);
    });

    it("emits well-formed frames for every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(ROWS * COLS);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line), `missing frame for pseudocode line ${line}`).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => [frame.stepNumber, frame.description])).toEqual(
            second.map((frame) => [frame.stepNumber, frame.description]),
        );
    });
});
