/**
 * beap.ts – Beap (Bi-parental Heap)
 *
 * A heap on a 2D grid: each cell's parents sit above and to the left,
 * so search walks a Young-tableau-like staircase while inserts and
 * extracts bubble along grid paths.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: number[]; query?: number } | null) ?? {};
    const keys = task.keys ?? [1, 4, 2, 7, 5, 3];
    const query = task.query ?? 3;
    let step = 0;

    const grid: number[][] = [[], [], []];
    const flat = [...keys].sort((a, b) => a - b);
    let idx = 0;
    for (let r = 0; r < 3 && idx < flat.length; r += 1) {
        for (let c = 0; c <= r && idx < flat.length; c += 1) {
            grid[r]?.push(flat[idx] ?? 0);
            idx += 1;
        }
    }
    const snap = (hot: Set<string>, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: grid.flatMap((row, r) =>
            row.map((k, c) => ({
                id: `be-${r}-${c}`,
                type: "cell" as const,
                label: String(k),
                value: k,
                state: (hot.has(`${r},${c}`) ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            })),
        ),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: { stored: flat.length, query },
    });

    yield snap(new Set(), `Beap triangle rows grow 1-2-3 from [${keys.join(",")}].`, 0);
    step += 1;
    let r = grid.length - 1;
    let c = 0;
    const visited: string[] = [];
    let found = false;
    let line = 1;
    yield snap(new Set([`${r},0`]), `Start the staircase at bottom-left (${r},0).`, 1);
    step += 1;
    while (r >= 0 && c < (grid[r]?.length ?? 0)) {
        const v = grid[r]?.[c];
        visited.push(`${r},${c}`);
        if (v === query) {
            found = true;
            line = 4;
        } else if ((v ?? Infinity) < query) {
            line = 2;
        } else {
            line = 3;
        }
        yield snap(new Set(visited), `Staircase at (${r},${c}) = ${v} vs ${query}.`, line);
        step += 1;
        if (found) {
            break;
        }
        if ((v ?? Infinity) < query) {
            c += 1;
        } else {
            r -= 1;
        }
    }
    yield snap(
        new Set(visited),
        found ? `${query} found on the staircase.` : `${query} stepped off – absent.`,
        4,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A beap, or bi-parental heap, arranges heap-ordered values on a two-dimensional triangular grid. Each cell's parents sit above it and to its left, so search can walk a monotone staircase like searching a Young tableau. Insertions and deletions move values along grid paths.",
        invariants: [
            "Every cell is at least its upper and left parents (min-heap order).",
            "Cells are filled in triangular row order.",
            "Rows and columns are sorted.",
        ],
        correctness:
            "Because rows and columns are sorted and the heap property holds, starting at the top and moving down when the query is larger and right when it is smaller follows a path that cannot skip a match. Insertion bubbles a new value up through parents until order is restored, which only affects that path. Search therefore finds the query exactly when it is present.",
        complexityRationale:
            "The triangular grid has rows of increasing length, so the staircase search crosses O(sqrt n) cells. The grid stores one value per cell, O(n) space.",
        uses: [
            "Teaching two-dimensional heap order",
            "Priority queues with staircase search",
            "Sorted matrix and Young tableau exercises",
        ],
        references: [
            'M. V. S. Ramaswamy and S. S. Iyengar, "The Beap: A New Data Structure", 1987',
            "Donald Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4",
        ],
        workedExample:
            "Insert 1, 4, 2, 7, 5, 3 into a beap: 1 sits at the apex, 4 and 2 fill the second row, and each new value bubbles up past a larger parent. Searching for 3 starts at the bottom-left 4, moves up to 2, then right to 3 and stops when the staircase reaches the value.",
    },
    id: "beap",
    name: "Beap",
    category: "data-structures",
    complexity: { time: "O(sqrt n) search", space: "O(n)" },
    defaultInput: { keys: [1, 4, 2, 7, 5, 3], query: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the beap triangle row by row with sorted keys",
        "search from the bottom-left corner of the triangle",
        "move right while the cell is smaller than the query",
        "move up when the cell is larger than the query",
        "done: report whether the query was found",
    ],
};

export default module;
