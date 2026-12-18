/**
 * shear-sort.ts – Shear Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shear sort lays values on a mesh and alternates sorting rows in opposite
 * directions with sorting columns top to bottom. After ⌈log2 rows⌉ + 1 phases
 * the mesh is fully ordered in snake order: row 0 left to right, row 1 right
 * to left, and so on. It shows how local sorting steps produce global order
 * on parallel grids.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log² n) comparisons
 *   Space: O(n) for the padded mesh
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The mesh is shown row by row as bars.
 *   - The row or column being sorted is YELLOW (comparing).
 *   - Values that changed position flash RED (swapped).
 *   - The final sorted readout is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After a row phase, even rows are ascending and odd rows descending.
 *   - After a column phase, every column is ascending top to bottom.
 *   - The snake read of the mesh is fully sorted.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: Number.isFinite(value) ? String(value) : "∞",
        value: Number.isFinite(value) ? value : 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Padded shear sort mesh: returns the final mesh and the sorted snake read. */
export function shearSortMesh(values: number[]): {
    phases: Array<{ mesh: number[]; kind: "rows" | "columns"; changed: number[] }>;
    rows: number;
    cols: number;
    sorted: number[];
} {
    const n = values.length;
    const cols = Math.max(2, Math.ceil(Math.sqrt(n)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const mesh = [...values, ...new Array<number>(rows * cols - n).fill(Infinity)];
    const phases: Array<{ mesh: number[]; kind: "rows" | "columns"; changed: number[] }> = [];

    const sortSegment = (start: number, length: number, descending: boolean): number[] => {
        const seg = mesh.slice(start, start + length).sort((x, y) => (descending ? y - x : x - y));
        const changed: number[] = [];
        for (let k = 0; k < length; k += 1) {
            if (mesh[start + k] !== seg[k]) changed.push(start + k);
            mesh[start + k] = seg[k] as number;
        }
        return changed;
    };

    const phaseCount = Math.min(20, Math.ceil(Math.log2(Math.max(rows, 2))) + 1);
    for (let ph = 0; ph < phaseCount; ph += 1) {
        const changedRows: number[] = [];
        for (let r = 0; r < rows; r += 1) {
            const start = r * cols;
            const length = Math.min(cols, rows * cols - start);
            changedRows.push(...sortSegment(start, length, r % 2 === 1));
        }
        phases.push({ mesh: [...mesh], kind: "rows", changed: changedRows });

        const changedCols: number[] = [];
        for (let c = 0; c < cols; c += 1) {
            const column: number[] = [];
            for (let r = 0; r < rows; r += 1) {
                const index = r * cols + c;
                if (index < mesh.length) column.push(index);
            }
            const sorted = column.map((index) => mesh[index] as number).sort((x, y) => x - y);
            column.forEach((index, k) => {
                if (mesh[index] !== sorted[k]) changedCols.push(index);
                mesh[index] = sorted[k] as number;
            });
        }
        phases.push({ mesh: [...mesh], kind: "columns", changed: changedCols });
    }

    const snake: number[] = [];
    for (let r = 0; r < rows; r += 1) {
        const row = mesh.slice(r * cols, r * cols + cols);
        if (r % 2 === 1) row.reverse();
        for (const v of row) if (Number.isFinite(v)) snake.push(v);
    }
    return { phases, rows, cols, sorted: snake };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const fallback: number[] = [7, 3, 5, 1, 6, 2, 4, 8];
    const arr: number[] = Array.isArray(input) ? [...(input as number[])] : [...fallback];
    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(arr),
        edges: [],
        description: "Mesh grid flattened to row-major order.",
        codeLineNumber: 0,
        layout: "array",
        meta: { length: arr.length },
    };
    if (arr.length === 0) {
        yield {
            stepNumber: step++,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – nothing to sort.",
            codeLineNumber: 0,
            layout: "array",
            meta: { length: 0 },
        };
        return;
    }
    const { phases, rows, cols, sorted } = shearSortMesh(arr);
    for (const [phaseIndex, phase] of phases.entries()) {
        const states = new Map<number, EntityState>();
        if (phase.kind === "rows") {
            for (let r = 0; r < rows; r += 1) {
                states.set(r * cols, "comparing");
                states.set(Math.min((r + 1) * cols, phase.mesh.length) - 1, "comparing");
            }
        } else {
            for (let c = 0; c < Math.min(cols, 8); c += 1) states.set(c, "comparing");
        }
        for (const index of phase.changed.slice(0, 12)) states.set(index, "swapped");
        yield {
            stepNumber: step++,
            entities: makeBars(phase.mesh, states),
            edges: [],
            description:
                phase.kind === "rows"
                    ? `Sort rows: even rows ascending, odd rows descending (${rows} by ${cols} mesh).`
                    : "Sort every column top to bottom.",
            codeLineNumber: phaseIndex === phases.length - 1 ? 3 : phase.kind === "rows" ? 1 : 2,
            layout: "array",
            meta: { length: phase.mesh.length, changed: phase.changed.length },
        };
    }
    yield {
        stepNumber: step++,
        entities: makeBars(
            sorted,
            new Map<number, EntityState>(sorted.map((_, i) => [i, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Snake read of the mesh is sorted: ${sorted.join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { length: sorted.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Shear sort lays values on a mesh and alternates sorting rows in opposite directions with sorting columns top to bottom. The alternating row directions create a snake-shaped order; each column pass pushes small values toward the top row and large values toward the bottom, so after a logarithmic number of phases the whole mesh is ordered.",
        invariants: [
            "After a row phase, even rows are ascending and odd rows descending.",
            "After a column phase, every column is ascending top to bottom.",
            "Every phase is a permutation of the same multiset of values.",
        ],
        correctness:
            "A 0-1 argument shows the mesh reaches snake order: after each row phase every row is clean in its direction, and a column sort moves the 0s up. The number of dirty rows halves every phase, so ⌈log2 rows⌉ + 1 phases suffice. Reading the mesh in snake order then yields a sorted sequence, and padding entries (+∞) end up last.",
        complexityRationale:
            "There are O(log rows) phases, each sorting rows or columns with O(n log n) comparisons worst case, so O(n log² n) comparisons. The mesh and padding use O(n) space.",
        uses: [
            "Sorting on mesh-connected parallel processors",
            "Teaching local-to-global ordering",
            "Image-processing hardware with row and column passes",
        ],
        references: [
            "Scherson and Sen, Parallel sorting in two-dimensional VLSI models of computation, IEEE Transactions on Computers, 1989",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.3",
        ],
        workedExample:
            "On a 2 by 4 mesh holding [7, 3, 5, 1] and [6, 2, 4, 8], a row phase sorts row 0 left to right and row 1 right to left; a column phase orders each column top to bottom. Repeating the pair ends in snake order [1, 2, 3, 4, 5, 6, 7, 8].",
    },
    id: "shear-sort",
    name: "Shear Sort",
    category: "sorting",
    complexity: { time: "O(n log² n)", space: "O(n)" },
    defaultInput: [7, 3, 5, 1, 6, 2, 4, 8],
    visualType: "array",
    run,
    pseudocode: [
        "start with the mesh in row-major order, padded with +∞",
        "sort rows alternately left-right and right-left",
        "sort every column top to bottom",
        "repeat the row and column passes until the mesh is ordered",
        "read the mesh in snake order; done: the readout is fully sorted",
    ],
};
export default module;
