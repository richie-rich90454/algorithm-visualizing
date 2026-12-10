/**
 * frechet-distance-discrete.ts – Discrete Fréchet Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Fréchet distance measures how far apart two curves are when a person
 * walks one curve and a dog walks the other, both allowed to vary their speed
 * but never to walk backwards. The discrete version restricts the walk to
 * vertices: we look for a monotone coupling of the two vertex sequences that
 * minimizes the largest distance between coupled vertices.
 *
 * With D[i][j] the coupling distance of the prefixes p[0..i] and q[0..j]:
 *
 *     D[i][j] = max( d(p_i, q_j),
 *                    min(D[i-1][j], D[i-1][j-1], D[i][j-1]) )
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m n)
 *   Space: O(m n) for the table (O(min(m, n)) with rolling rows)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The table cell being filled is BLUE (active).
 *   - Filled cells are GREY (visited).
 *   - The final cell is GREEN (sorted) and holds the answer.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Symmetric: the distance of p and q equals that of q and p.
 *   - Bounded below by the Hausdorff distance and above by the maximum of
 *     all pairwise vertex distances.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Euclidean distance between two points. */
function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Build the full DP grid for a snapshot, with the given states. */
function makeCells(
    rows: number,
    cols: number,
    values: number[][],
    state: (i: number, j: number) => EntityState,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            const value = values[i]?.[j];
            cells.push({
                id: `cell-${i}-${j}`,
                type: "cell" as const,
                label: value === undefined ? "·" : value.toFixed(2),
                value: value ?? 0,
                state: state(i, j),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        }
    }
    return cells;
}

/**
 * The Discrete Fréchet Distance generator.
 *
 * @param input `{ p, q }` – two polylines given as vertex lists.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: Pt[]; q?: Pt[] } | null) ?? {};
    const p: Pt[] = task.p ?? [
        [0, 0],
        [1, 0],
        [2, 1],
        [3, 0],
    ];
    const q: Pt[] = task.q ?? [
        [0, 1],
        [1, 1],
        [2, 0],
        [3, 1],
        [4, 1],
    ];

    const m = p.length;
    const n = q.length;

    if (m === 0 || n === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Empty polyline – the discrete Fréchet distance is defined as 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows: 0, cols: 0, distance: 0 },
        };
        return;
    }

    const values: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(0));
    const filled: boolean[][] = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
    let step = 0;

    const emit = (description: string, codeLineNumber: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(m, n, values, (i, j) => {
            if (filled[i]?.[j]) {
                return "visited";
            }
            return "idle";
        }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { rows: m, cols: n, ...meta },
    });

    yield emit(`${m}×${n} coupling table for the discrete Fréchet distance.`, 0, {
        p: m,
        q: n,
    });

    // Base corner.
    values[0]![0] = dist(p[0] as Pt, q[0] as Pt);
    filled[0]![0] = true;
    yield emit(`D[0][0] = d(p0, q0) = ${values[0]![0]!.toFixed(3)}.`, 1, { i: 0, j: 0, value: values[0]![0] });

    // First column: only "stay on q0" is possible.
    for (let i = 1; i < m; i += 1) {
        values[i]![0] = Math.max(values[i - 1]![0]!, dist(p[i] as Pt, q[0] as Pt));
        filled[i]![0] = true;
        yield emit(`D[${i}][0] = max(D[${i - 1}][0], d(p${i}, q0)) = ${values[i]![0]!.toFixed(3)}.`, 2, {
            i,
            j: 0,
            value: values[i]![0],
        });
    }

    // First row: only "stay on p0" is possible.
    for (let j = 1; j < n; j += 1) {
        values[0]![j] = Math.max(values[0]![j - 1]!, dist(p[0] as Pt, q[j] as Pt));
        filled[0]![j] = true;
        yield emit(`D[0][${j}] = max(D[0][${j - 1}], d(p0, q${j})) = ${values[0]![j]!.toFixed(3)}.`, 2, {
            i: 0,
            j,
            value: values[0]![j],
        });
    }

    // Interior recurrence.
    for (let i = 1; i < m; i += 1) {
        yield emit(`Row ${i}: for j from 1 to ${n - 1} compute the coupling cost.`, 3, { i });
        for (let j = 1; j < n; j += 1) {
            const direct = dist(p[i] as Pt, q[j] as Pt);
            const best = Math.min(
                values[i - 1]![j]!,
                values[i - 1]![j - 1]!,
                values[i]![j - 1]!,
            );
            values[i]![j] = Math.max(direct, best);
            filled[i]![j] = true;
            yield emit(
                `D[${i}][${j}] = max(d(p${i}, q${j})=${direct.toFixed(3)}, min(up, diag, left)=${best.toFixed(3)}) = ${values[i]![j]!.toFixed(3)}.`,
                4,
                { i, j, value: values[i]![j] },
            );
        }
    }

    const answer = values[m - 1]![n - 1]!;
    yield {
        stepNumber: step,
        entities: makeCells(m, n, values, (i, j) =>
            i === m - 1 && j === n - 1 ? "sorted" : filled[i]?.[j] ? "visited" : "idle",
        ),
        edges: [],
        description: `Discrete Fréchet distance = ${answer.toFixed(3)} (the minimax coupling cost).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: m, cols: n, distance: answer },
    };
}

/** The Discrete Fréchet Distance module, registered with the engine. */
const module: AlgorithmModule = {
    id: "frechet-distance-discrete",
    name: "Fréchet Distance (Discrete)",
    category: "geometry",
    complexity: { time: "O(m n)", space: "O(m n)" },
    defaultInput: {
        p: [
            [0, 0],
            [1, 0],
            [2, 1],
            [3, 0],
        ],
        q: [
            [0, 1],
            [1, 1],
            [2, 0],
            [3, 1],
            [4, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given polylines p[0..m-1] and q[0..n-1]",
        "D[0][0] = distance(p0, q0)",
        "fill first row and column by carrying the running maximum",
        "for i from 1 to m-1 and j from 1 to n-1",
        "D[i][j] = max(distance(pi, qj), min(D[i-1][j-1], D[i-1][j], D[i][j-1]))",
        "answer = D[m-1][n-1], the minimax monotone coupling",
    ],
    education: {
        intuition:
            "Imagine a person walking along one polyline and a dog along the other. Both may speed up or slow down but never move backwards. The Fréchet distance is the smallest leash length that makes the walk possible. Discretizing the walk to vertices turns this into a dynamic program over prefix pairs.",
        invariants: [
            "D[i][j] is the best (minimal maximum) coupling cost for the prefixes p[0..i] and q[0..j].",
            "Every coupling reaches (i, j) from (i-1, j), (i-1, j-1), or (i, j-1), so the recurrence covers all monotone walks.",
            "D is nondecreasing along each row and column because prefixes only grow.",
        ],
        correctness:
            "A monotone coupling of the two vertex sequences is exactly a lattice path from (0,0) to (m-1,n-1) using right, down, and diagonal steps. Its cost is the maximum vertex distance along the path. The recurrence assigns to each cell the cheapest possible maximum over all paths reaching it, by taking the direct distance and the best predecessor. Induction on i+j proves D holds the optimum, and the final cell is the optimum coupling cost.",
        complexityRationale:
            "The table has m·n entries and each is computed in constant time from three neighbors, so time is O(mn). Storing the whole table takes O(mn) space; keeping only the previous row reduces it to O(min(m,n)), which the visualization does not do because it shows the full table.",
        uses: [
            "Comparing handwritten strokes and GPS trajectories",
            "Shape matching in computer vision",
            "Protein backbone and motion-capture sequence comparison",
        ],
        references: [
            "Eiter and Mannila, Computing the Discrete Fréchet Distance, Technical Report (1994)",
            "Alt and Godau, Computing the Fréchet Distance Between Two Polygonal Curves, IJCGA (1995)",
        ],
        workedExample:
            "For p = (0,0), (1,0) and q = (0,1), (1,1): D[0][0] = 1 and D[0][1] = 1. Then D[1][0] = max(1, 1) = 1 and D[1][1] = max(d((1,0),(1,1)) = 1, min(1, 1, 1)) = 1. The discrete Fréchet distance is 1, achieved by the coupling (0,0)-(0,1), (1,0)-(1,1).",
    },
};

export default module;
