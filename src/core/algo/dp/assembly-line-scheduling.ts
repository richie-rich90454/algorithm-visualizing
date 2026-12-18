/**
 * assembly-line-scheduling.ts – Assembly Line Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A product is assembled through n stations, and each station exists on two
 * parallel lines. Station j on line i takes a[i][j] time. Moving from station
 * j on one line to station j+1 on the other costs a transfer time. The DP keeps
 * the fastest time to leave each station:
 *
 *   f[0][j] = a[0][j] + min(f[0][j-1], f[1][j-1] + t[1][j-1])
 *   f[1][j] = a[1][j] + min(f[1][j-1], f[0][j-1] + t[0][j-1])
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) – two rows, reducible to O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Finished cells are BLUE (visited).
 *   - Uncomputed cells stay GRAY (unvisited).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_A = [
    [4, 5, 3, 2],
    [2, 10, 1, 4],
];
const DEFAULT_T = [
    [0, 7, 4, 5],
    [0, 9, 2, 8],
];
const DEFAULT_ENTRY = [3, 2];
const DEFAULT_EXIT = [3, 4];

function formatCost(value: number): string {
    return Number.isFinite(value) ? String(value) : ".";
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const tableRow = table[row];
        if (!tableRow) {
            continue;
        }
        for (let col = 0; col < tableRow.length; col += 1) {
            const value = tableRow[col] ?? 0;
            const key = `${row},${col}`;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: formatCost(value),
                value: Number.isFinite(value) ? value : 0,
                state: states.get(key) ?? (Number.isFinite(value) ? "visited" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            a?: number[][];
            t?: number[][];
            entry?: number[];
            exit?: number[];
        } | null) ?? {};
    const a = task.a ?? DEFAULT_A;
    const t = task.t ?? DEFAULT_T;
    const entry = task.entry ?? DEFAULT_ENTRY;
    const exit = task.exit ?? DEFAULT_EXIT;

    // The recurrence has two lines; a shorter input still needs both rows.
    const lineCount = Math.max(2, a.length);
    const stationCount = a[0]?.length ?? 0;
    const f: number[][] = Array.from({ length: lineCount }, () =>
        new Array<number>(stationCount).fill(Number.POSITIVE_INFINITY),
    );
    let step = 0;

    // Line 0: entry costs plus the first station on each line.
    for (let line = 0; line < lineCount; line += 1) {
        const station = a[line]?.[0] ?? 0;
        f[line]![0] = (entry[line] ?? 0) + station;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            f,
            new Map<string, EntityState>([
                ["0,0", "comparing"],
                ["1,0", "comparing"],
            ]),
        ),
        edges: [],
        description: `Entry times ${entry.join(", ")}: first station costs ${f[0]?.[0]} and ${f[1]?.[0]}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { stations: stationCount },
    };
    step += 1;

    for (let j = 1; j < stationCount; j += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(f),
            edges: [],
            description: `Station ${j}: combine the previous station on each line.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { station: j },
        };
        step += 1;

        const stay0 = f[0]?.[j - 1] ?? 0;
        const switch0 = (f[1]?.[j - 1] ?? 0) + (t[1]?.[j - 1] ?? 0);
        f[0]![j] = (a[0]?.[j] ?? 0) + Math.min(stay0, switch0);
        yield {
            stepNumber: step,
            entities: makeCells(f, new Map<string, EntityState>([[`0,${j}`, "comparing"]])),
            edges: [],
            description: `Line 0 station ${j}: min(${stay0}, ${switch0}) + ${a[0]?.[j] ?? 0} = ${f[0]?.[j]}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { station: j, line: 0, value: f[0]?.[j] ?? 0 },
        };
        step += 1;

        const stay1 = f[1]?.[j - 1] ?? 0;
        const switch1 = (f[0]?.[j - 1] ?? 0) + (t[0]?.[j - 1] ?? 0);
        f[1]![j] = (a[1]?.[j] ?? 0) + Math.min(stay1, switch1);
        yield {
            stepNumber: step,
            entities: makeCells(f, new Map<string, EntityState>([[`1,${j}`, "comparing"]])),
            edges: [],
            description: `Line 1 station ${j}: min(${stay1}, ${switch1}) + ${a[1]?.[j] ?? 0} = ${f[1]?.[j]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { station: j, line: 1, value: f[1]?.[j] ?? 0 },
        };
        step += 1;
    }

    const last = stationCount - 1;
    const finish0 = (f[0]?.[last] ?? 0) + (exit[0] ?? 0);
    const finish1 = (f[1]?.[last] ?? 0) + (exit[1] ?? 0);
    const answer = Math.min(finish0, finish1);

    yield {
        stepNumber: step,
        entities: makeCells(
            f,
            new Map<string, EntityState>([
                [`0,${last}`, "sorted"],
                [`1,${last}`, "sorted"],
            ]),
        ),
        edges: [],
        description: `Add exit times: line 0 = ${finish0}, line 1 = ${finish1}; fastest = ${answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answer },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(f),
        edges: [],
        description: `Fastest assembly time = ${answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    id: "assembly-line-scheduling",
    name: "Assembly Line Scheduling",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { a: DEFAULT_A, t: DEFAULT_T, entry: DEFAULT_ENTRY, exit: DEFAULT_EXIT },
    visualType: "grid",
    run,
    pseudocode: [
        "set f[0][0] <- e0 + a[0][0] and f[1][0] <- e1 + a[1][0]",
        "for station j from 1 to n-1:",
        "  f[0][j] <- a[0][j] + min(f[0][j-1], f[1][j-1] + t[1][j-1])",
        "  f[1][j] <- a[1][j] + min(f[1][j-1], f[0][j-1] + t[0][j-1])",
        "answer <- min(f[0][n-1] + x0, f[1][n-1] + x1)",
        "done: answer is the fastest total assembly time",
    ],
    education: {
        intuition:
            "At every station the fastest way to get there comes from the same line one station earlier, or from the other line plus a transfer. Keeping only the best time per station is enough because later decisions never need a slower way to reach the same place.",
        invariants: [
            "f[i][j] is the fastest time to finish station j on line i.",
            "Every f[i][j] is final before station j+1 uses it.",
            "Only two values per station are needed, one per line.",
        ],
        correctness:
            "Any schedule reaching station j on line i either stayed on line i or switched from the other line at station j-1. Those two cases are exhaustive, so the minimum recurrence is exact. Induction over j proves each entry optimal, and adding the exit costs gives the global optimum.",
        complexityRationale:
            "There are 2(n-1) station states, each with constant work, so the time is O(n). Storing the full table takes O(n) space; two rolling values reduce it to O(1).",
        uses: [
            "Manufacturing and pipeline scheduling",
            "Two-machine or two-route production planning",
            "Teaching the multi-state DP recurrence",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Section 15.1",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
        ],
        workedExample:
            "With entry [3,2], station times [[4,5,3,2],[2,10,1,4]], transfers [[0,7,4,5],[0,9,2,8]], and exit [3,4], the shortest schedule ends at station 3 with cost 20.",
    },
};

export default module;
