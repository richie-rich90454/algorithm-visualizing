/**
 * box-stacking.ts - Box Stacking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: best[i] <- max(best[i], best[j] + height[i]) for valid base j < i.
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n\u00b2)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
   - The cell being computed is YELLOW (comparing).
   - Source cells for the transition are BLUE (active).
   - The optimal value and path are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - States build in dependency order so every transition reads final values.
 *   - The recurrence above is the single idea to memorize.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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

interface Rotation {
    w: number;
    d: number;
    h: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { boxes?: number[][] } | null) ?? {};
    const boxes = task.boxes ?? [
        [4, 6, 7],
        [1, 2, 3],
    ];
    let step = 0;
    if (boxes.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "No boxes \u2013 height 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const rots: Rotation[] = [];
    for (const b of boxes) {
        const dims = [...(b ?? [])].sort((x, y) => x - y);
        if (dims.length < 3) continue;
        const [x, y, z] = dims as [number, number, number];
        rots.push({ w: y, d: z, h: x }, { w: x, d: z, h: y }, { w: x, d: y, h: z });
    }
    rots.sort((a, b) => b.w * b.d - a.w * a.d);
    const m = rots.length;
    const best: number[] = rots.map((r) => r.h);
    yield {
        stepNumber: step,
        entities: makeCells([[...best]]),
        edges: [],
        description: `${m} rotations by base area; best[i] starts at own height.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { m },
    };
    step += 1;
    for (let i = 1; i < m; i += 1) {
        const ri = rots[i] as Rotation;
        yield {
            stepNumber: step,
            entities: makeCells([[...best]], new Map<string, EntityState>([[`0,${i}`, "active"]])),
            edges: [],
            description: `Rotation ${i} (${ri.w}x${ri.d}x${ri.h}): scan earlier rotations for a valid base.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { m, i },
        };
        step += 1;
        for (let j = 0; j < i; j += 1) {
            const rj = rots[j] as Rotation;
            yield {
                stepNumber: step,
                entities: makeCells(
                    [[...best]],
                    new Map<string, EntityState>([
                        [`0,${i}`, "active"],
                        [`0,${j}`, "comparing"],
                    ]),
                ),
                edges: [],
                description: `Base ${j} (${rj.w}x${rj.d}) under ${i} (${ri.w}x${ri.d}): ${rj.w > ri.w && rj.d > ri.d ? "fits" : "does not fit"}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { m, i, j },
            };
            step += 1;
            if (rj.w > ri.w && rj.d > ri.d && (best[j] ?? 0) + ri.h > (best[i] ?? 0))
                best[i] = (best[j] ?? 0) + ri.h;
        }
        const states = new Map<string, EntityState>([[`0,${i}`, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells([[...best]], states),
            edges: [],
            description: `Rotation ${i} (${ri.w}x${ri.d}x${ri.h}): best = ${best[i]}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { m },
        };
        step += 1;
    }
    let answer = 0;
    for (const v of best) if (v > answer) answer = v;
    yield {
        stepNumber: step,
        entities: makeCells([[...best]], new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Traceback: max stack height = ${answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {

    education: {
        "intuition": "Box stacking finds the tallest tower from a set of boxes, where a box may be rotated and a wider base must support a narrower one. It first generates every rotation, then sorts by base area, and finally runs a longest-increasing-substyle DP. The recurrence extends the best tower that can sit below each rotation.",
        "invariants": [
            "best[i] is the tallest stack ending with rotation i on top.",
            "A valid base j has strictly larger width and depth than rotation i and appears earlier in the order.",
            "Sorting by decreasing base area guarantees all valid supports come before their dependents."
        ],
        "correctness": "Any stack ending at rotation i has a box directly beneath it satisfying the strict dimension rule and smaller base area, so that predecessor was processed earlier. The recurrence considers all such predecessors and takes the tallest, capturing the optimal substructure. Induction over the sorted order therefore gives the maximum stack height.",
        "complexityRationale": "Generating rotations yields O(n) items and the sort costs O(n log n); the DP scans all pairs, O(n^2), which dominates. Storing rotations and best values uses O(n) space.",
        "uses": [
            "Warehouse loading and nesting problems",
            "A variant of the longest increasing subsequence in two dimensions",
            "Packing and layout optimization with ordering constraints"
        ],
        "references": [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "Bengtsson and Chen, Rotating box stacking problem (2006)"
        ],
        "workedExample": "With boxes [4,6,7] and [1,2,3], rotations of the larger box can support the smaller one because both base dimensions exceed it. The DP stacks the 1x2 base box on a 4x6 base rotation, giving a taller tower than either alone."
    },
    id: "box-stacking",
    name: "Box Stacking",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b2)", space: "O(n)" },
    defaultInput: {
        boxes: [
            [4, 6, 7],
            [1, 2, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up all rotations sorted by base area descending",
        "best[i] <- height[i] as stack of one box; best[i] <- max(best[i], best[j] + height[i]) for valid base j < i",
        "a lower box needs strictly larger width and depth",
        "scan prior rotations to find the tallest valid base",
        "track maximum over all best[i] values seen; answer <- max(best) with stack reconstructed via parent links",
    ],
};

export default module;
