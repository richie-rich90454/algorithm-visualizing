/**
 * polyomino-enumeration.ts - Count fixed polyominoes by growing and deduplicating.
 *
 * A polyomino is an edge-connected set of unit cells. Two sets that differ only
 * by a translation are the same fixed polyomino, while rotations and reflections
 * are counted separately. The module grows every shape of size k into shapes of
 * size k + 1 by adding one boundary cell, normalizes each candidate so its
 * smallest row and column are zero, and keeps it only if that canonical key is
 * new. After reaching size n the size of the set is the answer.
 *
 *   Time:  O(sum over sizes of shapes * boundary)
 *   Space: O(number of shapes of size n)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Cell = [number, number];

const DIRECTIONS: Cell[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

/** Translate a shape to the origin and sort its cells into a stable key. */
function canonical(cells: Cell[]): { key: string; cells: Cell[] } {
    const minRow = Math.min(...cells.map(([row]) => row));
    const minCol = Math.min(...cells.map(([, col]) => col));
    const normalized = cells
        .map(([row, col]) => [row - minRow, col - minCol] as Cell)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return { key: normalized.map(([row, col]) => `${row},${col}`).join(";"), cells: normalized };
}

/** Every empty cell edge-adjacent to the shape, sorted for determinism. */
function boundary(cells: Cell[]): Cell[] {
    const occupied = new Set(cells.map(([row, col]) => `${row},${col}`));
    const seen = new Map<string, Cell>();
    for (const [row, col] of cells) {
        for (const [dr, dc] of DIRECTIONS) {
            const next: Cell = [row + dr, col + dc];
            const key = `${next[0]},${next[1]}`;
            if (!occupied.has(key) && !seen.has(key)) seen.set(key, next);
        }
    }
    return [...seen.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { n?: number } | null) ?? {};
    const n = Math.max(1, Math.min(6, typeof cfg.n === "number" ? Math.trunc(cfg.n) : 5));

    let shapes: Cell[][] = [[[0, 0]]];
    let current: Cell[] = [[0, 0]];
    let marker: Cell | null = null;
    let candidates = 0;
    let accepted = 0;
    let step = 0;

    const frame = (line: number, description: string, meta: Record<string, number | string> = {}): VisualFrame => {
        const entities: VisualEntity[] = current.map(([row, col]) => ({
            id: `cell-${row}-${col}`,
            type: "cell" as const,
            label: `${row},${col}`,
            value: `${row},${col}`,
            state: (marker && marker[0] === row && marker[1] === col ? "active" : "sorted") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { size: current.length, shapes: shapes.length, candidates, accepted, ...meta },
        };
    };

    yield frame(0, "Start from the single-cell polyomino.");
    step += 1;

    for (let size = 1; size < n; size += 1) {
        yield frame(1, `Grow every ${size}-cell shape into the set of ${size + 1}-cell shapes.`);
        step += 1;

        const next = new Map<string, Cell[]>();
        for (const shape of shapes) {
            current = shape;
            marker = null;
            const border = boundary(shape);
            yield frame(2, `Inspect a ${size}-cell shape with ${border.length} empty neighbor(s).`);
            step += 1;

            for (const q of border) {
                candidates += 1;
                current = [...shape, q];
                marker = q;
                yield frame(3, `Attach the empty neighbor (${q[0]}, ${q[1]}) to form a candidate.`);
                step += 1;

                const grown = canonical(current);
                current = grown.cells;
                marker = null;
                const fresh = !next.has(grown.key);
                if (fresh) {
                    next.set(grown.key, grown.cells);
                    accepted += 1;
                }
                yield frame(fresh ? 5 : 4, fresh
                    ? `Canonical key ${grown.key} is new, so keep the shape.`
                    : `Canonical key ${grown.key} was already seen, so drop the duplicate.`);
                step += 1;
            }
        }

        shapes = [...next.values()];
        yield frame(6, `The ${size + 1}-cell set now holds ${shapes.length} shape(s).`);
        step += 1;
    }

    current = shapes[0] ?? [[0, 0]];
    marker = null;
    yield frame(7, `Done: there are ${shapes.length} fixed polyomino(es) with ${n} cell(s).`, { count: shapes.length });
}

const mod: AlgorithmModule = {
    id: "polyomino-enumeration",
    name: "Polyomino Enumeration",
    category: "math",
    complexity: { time: "O(sum over sizes of shapes * boundary)", space: "O(shapes of size n)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the one-cell polyomino at the origin",
        "for each larger size up to n, build the next set of shapes",
        "take the next shape and list its empty edge neighbors",
        "attach one neighbor to form a candidate shape",
        "translate the candidate so its smallest row and column are zero",
        "keep it only if its canonical key has not been seen",
        "when the set for size n is complete, its size is the answer",
        "done: report the number of fixed polyominoes",
    ],
    education: {
        intuition:
            "Polyominoes are connected blobs of unit squares. Instead of searching all cell sets, the module grows shapes one cell at a time and stores each shape under a translation-normalized key. Duplicates that arise from different growth orders collapse in a hash set, so the size of the set at level n is exactly the number of distinct shapes.",
        invariants: [
            "Every stored shape is edge-connected and has at least one cell at row zero and one cell at column zero.",
            "Shapes at level k have exactly k cells.",
            "Two shapes with the same canonical key are translations of each other and are stored once.",
        ],
        correctness:
            "Any polyomino of size k + 1 has a spanning growth order, so removing some boundary cell yields a connected shape of size k that is already in the level-k set. Growing every level-k shape by every boundary cell therefore reaches every level-(k+1) shape. Canonicalization identifies exactly the translation-equivalent candidates, and the hash set removes them, so the final set contains each fixed polyomino once.",
        complexityRationale:
            "At level k the work is proportional to the number of level-k shapes times their average boundary size, and every candidate is normalized in O(k log k). The largest set, at level n, dominates the memory, giving the stated bounds.",
        uses: [
            "Enumerating lattice animals in statistical physics and percolation",
            "Counting free and one-sided polyominoes in combinatorics",
            "Generating test shapes for tiling and packing solvers",
        ],
        references: [
            "Golomb, Polyominoes, Princeton University Press",
            "Redelmeier, Counting Polyominoes: Yet Another Attack, Discrete Mathematics, 1981",
            "OEIS A001168, Number of fixed polyominoes with n cells",
        ],
        workedExample:
            "For n = 3 the level-one set is the single cell and level two holds the two dominoes. Growing them gives six distinct three-cell shapes: the straight tromino in two orientations and the L tromino in four orientations. The final count is 6, matching OEIS A001168.",
    },
};

export default mod;
