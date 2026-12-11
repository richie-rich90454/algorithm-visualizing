/**
 * ulam-spiral.ts - The Ulam Prime Spiral.
 *
 * Positive integers are written on a square spiral that starts at 1 in the
 * center and winds counterclockwise. Marking the primes reveals diagonal
 * streaks, the visual hint that motivated serious study of prime gaps.
 *
 *   Time:  O(n^2 * sqrt(n))
 *   Space: O(n^2)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SIZE = 11;
/** Right, up, left, down in screen coordinates: each turn is a left turn. */
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 0],
];

/** Trial division up to the square root. */
function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        if (value % divisor === 0) return false;
    }
    return true;
}

/** Flatten the spiral grid into cell entities. */
function makeCells(grid: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    grid.forEach((row, r) => {
        row.forEach((value, c) => {
            const key = `${r}-${c}`;
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value === 0 ? "" : String(value),
                value,
                state: states.get(key) ?? (value === 0 ? "unvisited" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number } | null) ?? {};
    let size = Math.max(5, Math.min(31, typeof task.size === "number" ? Math.trunc(task.size) : DEFAULT_SIZE));
    if (size % 2 === 0) size += 1;
    const center = Math.floor(size / 2);
    const total = size * size;

    const grid: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    let row = center;
    let col = center;
    let direction = 0;
    let arm = 1;
    let moved = 0;
    let turns = 0;
    let primes = 0;
    let step = 0;

    grid[row]![col] = 1;
    yield {
        stepNumber: step,
        entities: makeCells(grid, new Map([[`${row}-${col}`, "active" as EntityState]])),
        edges: [],
        description: `Place 1 at the center of a ${size} by ${size} spiral.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { size, k: 1, row, col, primes, arm },
    };
    step += 1;

    for (let k = 2; k <= total; k += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(grid, new Map([[`${row}-${col}`, "comparing" as EntityState]])),
            edges: [],
            description: `Next number ${k}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { size, k, row, col, primes, arm },
        };
        step += 1;

        if (moved === arm) {
            direction = (direction + 1) % 4;
            turns += 1;
            if (turns % 2 === 0) arm += 1;
            moved = 0;
            yield {
                stepNumber: step,
                entities: makeCells(grid, new Map([[`${row}-${col}`, "comparing" as EntityState]])),
                edges: [],
                description: `Arm complete: turn left and start an arm of length ${arm}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { size, k, row, col, primes, arm, turns },
            };
            step += 1;
        }

        const [dr, dc] = DIRECTIONS[direction] ?? [0, 1];
        row += dr;
        col += dc;
        moved += 1;
        grid[row]![col] = k;
        yield {
            stepNumber: step,
            entities: makeCells(grid, new Map([[`${row}-${col}`, "active" as EntityState]])),
            edges: [],
            description: `Write ${k} at row ${row}, column ${col}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { size, k, row, col, primes, arm },
        };
        step += 1;

        if (isPrime(k)) {
            primes += 1;
            yield {
                stepNumber: step,
                entities: makeCells(grid, new Map([[`${row}-${col}`, "highlight" as EntityState]])),
                edges: [],
                description: `${k} is prime; ${primes} prime(s) placed so far.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { size, k, row, col, primes, arm },
            };
            step += 1;
        }
    }

    const primeStates = new Map<string, EntityState>();
    grid.forEach((record, r) => {
        record.forEach((value, c) => {
            if (isPrime(value)) primeStates.set(`${r}-${c}`, "highlight");
        });
    });
    yield {
        stepNumber: step,
        entities: makeCells(grid, primeStates),
        edges: [],
        description: `Done: ${primes} primes among the numbers 2 through ${total}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { size, primes, grid: grid.map((record) => record.slice()) },
    };
}

/** The Ulam spiral module. */
const module: AlgorithmModule = {
    id: "ulam-spiral",
    name: "Ulam Prime Spiral",
    category: "math",
    complexity: { time: "O(n^2 sqrt n)", space: "O(n^2)" },
    defaultInput: { size: DEFAULT_SIZE },
    visualType: "grid",
    run,
    pseudocode: [
        "start with 1 at the center of an odd n by n grid; arm length is 1",
        "for each k from 2 to n squared",
        "turn left when the current arm is complete, and grow the arm every two turns",
        "step forward and write k in the new cell",
        "mark k as prime when no divisor from 2 to its square root divides it",
        "done: report the prime count",
    ],
    education: {
        intuition:
            "The spiral lays the integers on a lattice instead of a line. Because consecutive values differ by a fixed step along each arm, numbers sharing a quadratic form land on the same diagonals, and primes pile up on some of them while avoiding others.",
        invariants: [
            "Every cell visited so far holds exactly one distinct number.",
            "The numbers 1..k form a contiguous spiral path of unit steps.",
            "The arm length grows by one after every second turn.",
        ],
        correctness:
            "The walk starts at the center and repeatedly moves one cell in the current direction, turning left when the step count reaches the arm length. This traces the standard square spiral, so cells are written in increasing order along a simple path and no cell is overwritten. Primality is decided by checking every divisor up to the square root, which is sufficient because a composite has a factor no larger than its square root.",
        complexityRationale:
            "There are n^2 numbers, and each primality test costs at most sqrt(n^2) = n trial divisions, so the run takes O(n^2 * n) time in the worst case (O(n^2 sqrt n) average). The grid stores n^2 cells, so space is O(n^2).",
        uses: [
            "Visual exploration of prime distribution and polynomial patterns",
            "Teaching the connection between quadratic forms and primes",
            "Generating test data for number theory experiments",
        ],
        references: [
            "Stein, Ulam, and Wells, 'A Visual Display of Some Properties of the Distribution of Primes', American Mathematical Monthly, 1964",
            "Gardner, 'Mathematical Games', Scientific American, 1964",
        ],
        workedExample:
            "On a 3 by 3 grid the path is 1 in the center, 2 right, 3 up, 4 left, 5 left, 6 down, 7 down, 8 right, 9 right, giving primes 2, 3, 5, and 7 on the first ring.",
    },
};

export default module;
