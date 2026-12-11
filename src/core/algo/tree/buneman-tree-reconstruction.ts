/**
 * buneman-tree-reconstruction.ts – Rebuild a tree from an additive distance matrix.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A matrix of pairwise leaf distances is additive when the leaves can be placed
 * on a weighted tree so that every entry equals the path length between the two
 * leaves. Additivity is exactly the four-point condition: for every quartet the
 * two largest of D[a][b] + D[c][d], D[a][c] + D[b][d], D[a][d] + D[b][c] agree.
 *
 * When the condition holds, a cherry pair i, j is a pair whose distance
 * difference D[i][k] - D[j][k] is the same for every other leaf k. Their limbs
 * meet at one internal node, so the pair is replaced by that node with reduced
 * distances D[x][k] = (D[i][k] + D[j][k] - D[i][j]) / 2, and the process
 * repeats until a single node remains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) – cherry search over pairs and remaining leaves
 *   Space: O(n^2) – the shrunk distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cherry pair under consideration is YELLOW (comparing).
 *   - A freshly created internal node is ORANGE (active).
 *   - Nodes already folded into the tree are BLUE (visited).
 *   - The finished tree is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BunemanInput {
    labels?: string[];
    matrix?: number[][];
}

const DEFAULT_LABELS = ["A", "B", "C", "D", "E"];
const DEFAULT_MATRIX = [
    [0, 2, 4, 5, 5],
    [2, 0, 4, 5, 5],
    [4, 4, 0, 3, 3],
    [5, 5, 3, 0, 2],
    [5, 5, 3, 2, 0],
];

/** Read a matrix entry, treating anything missing or non-finite as zero. */
function cell(matrix: number[][], a: number, b: number): number {
    const value = matrix[a]?.[b];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BunemanInput | null) ?? {};
    const labels =
        Array.isArray(task.labels) && task.labels.length > 0
            ? task.labels.map(String)
            : [...DEFAULT_LABELS];
    const rawMatrix = Array.isArray(task.matrix) ? task.matrix : DEFAULT_MATRIX;
    const matrix: number[][] = labels.map((_, a) => labels.map((_, b) => cell(rawMatrix, a, b)));

    const order: string[] = [...labels];
    const parent = new Map<string, string | null>();
    const edgeLength = new Map<string, number>();
    const state = new Map<string, EntityState>();
    for (const id of labels) {
        parent.set(id, null);
        state.set(id, "idle");
    }
    let internalCount = 0;
    let step = 0;

    const nodes = (): VisualEntity[] =>
        order.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent.get(id) ?? "root" },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of order) {
            const p = parent.get(id);
            if (p !== null && p !== undefined) {
                const len = edgeLength.get(id) ?? 0;
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: len.toFixed(1),
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const pathToRoot = (id: string): string[] => {
        const chain: string[] = [];
        let cursor: string | null = id;
        let guard = 0;
        while (cursor !== null && guard < order.length + 1) {
            chain.push(cursor);
            cursor = parent.get(cursor) ?? null;
            guard += 1;
        }
        return chain;
    };

    const rootDistance = (id: string): number => {
        let total = 0;
        let cursor: string | null = id;
        let guard = 0;
        while (cursor !== null && guard < order.length + 1) {
            total += edgeLength.get(cursor) ?? 0;
            cursor = parent.get(cursor) ?? null;
            guard += 1;
        }
        return total;
    };

    const treeDistance = (a: string, b: string): number => {
        const chainA = pathToRoot(a);
        const setA = new Set(chainA);
        let cursor: string | null = b;
        let guard = 0;
        while (cursor !== null && guard < order.length + 1) {
            if (setA.has(cursor)) {
                return rootDistance(a) + rootDistance(b) - 2 * rootDistance(cursor);
            }
            cursor = parent.get(cursor) ?? null;
            guard += 1;
        }
        return 0;
    };

    if (labels.length === 0) {
        yield emit("The distance matrix has no leaves, so there is nothing to reconstruct.", 0, {
            additive: true,
            maxError: 0,
        });
        return;
    }

    // Frame 0: the raw data.
    yield emit(
        `Read a ${labels.length} by ${labels.length} distance matrix over ${labels.join(", ")}.`,
        0,
        { leaves: labels.length, additive: true },
    );
    step += 1;

    // Four-point check over every quartet.
    let violations = 0;
    let quartets = 0;
    for (let a = 0; a < labels.length; a += 1) {
        for (let b = a + 1; b < labels.length; b += 1) {
            for (let c = b + 1; c < labels.length; c += 1) {
                for (let d = c + 1; d < labels.length; d += 1) {
                    quartets += 1;
                    const s1 = cell(matrix, a, b) + cell(matrix, c, d);
                    const s2 = cell(matrix, a, c) + cell(matrix, b, d);
                    const s3 = cell(matrix, a, d) + cell(matrix, b, c);
                    const sums = [s1, s2, s3].sort((x, y) => y - x);
                    if (Math.abs((sums[0] ?? 0) - (sums[1] ?? 0)) > 1e-9) {
                        violations += 1;
                    }
                }
            }
        }
    }
    yield emit(
        violations === 0
            ? `The four-point condition holds for all ${quartets} quartets, so the matrix is additive.`
            : `The four-point condition fails for ${violations} of ${quartets} quartets; the tree will only approximate the matrix.`,
        1,
        { quartets, violations, additive: violations === 0 },
    );
    step += 1;

    // Shrunk distance table keyed by ordered pair.
    const table = new Map<string, number>();
    const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    for (let a = 0; a < labels.length; a += 1) {
        for (let b = a + 1; b < labels.length; b += 1) {
            table.set(key(labels[a] ?? "", labels[b] ?? ""), cell(matrix, a, b));
        }
    }
    const distance = (a: string, b: string): number => (a === b ? 0 : (table.get(key(a, b)) ?? 0));

    let active = [...labels];
    let guard = 0;
    while (active.length > 1 && guard < labels.length + 2) {
        guard += 1;

        // Line 2: pick a cherry, the pair whose difference is constant.
        let bestI = active[0] ?? "";
        let bestJ = active[1] ?? "";
        let bestSpread = Number.POSITIVE_INFINITY;
        let bestConstant = 0;
        for (let a = 0; a < active.length; a += 1) {
            for (let b = a + 1; b < active.length; b += 1) {
                const i = active[a] ?? "";
                const j = active[b] ?? "";
                const diffs = active
                    .filter((k) => k !== i && k !== j)
                    .map((k) => distance(i, k) - distance(j, k));
                const mean = diffs.length === 0 ? 0 : diffs.reduce((s, v) => s + v, 0) / diffs.length;
                const spread = diffs.reduce((s, v) => s + Math.abs(v - mean), 0);
                if (spread < bestSpread - 1e-12) {
                    bestSpread = spread;
                    bestI = i;
                    bestJ = j;
                    bestConstant = mean;
                }
            }
        }

        for (const id of active) state.set(id, "idle");
        state.set(bestI, "comparing");
        state.set(bestJ, "comparing");
        yield emit(
            bestSpread < 1e-9
                ? `Cherry ${bestI}, ${bestJ}: D[${bestI}][k] - D[${bestJ}][k] equals ${bestConstant.toFixed(1)} for every other leaf.`
                : `No exact cherry remains; using ${bestI}, ${bestJ} with difference spread ${bestSpread.toFixed(2)}.`,
            2,
            { cherry: [bestI, bestJ], spread: bestSpread, active: [...active] },
        );
        step += 1;

        // Line 3: limb lengths.
        const dij = distance(bestI, bestJ);
        const limbI = Math.max(0, (dij + bestConstant) / 2);
        const limbJ = Math.max(0, dij - limbI);
        yield emit(
            `Limb lengths: ${bestI} = ${limbI.toFixed(1)}, ${bestJ} = ${limbJ.toFixed(1)} from D = ${dij.toFixed(1)}.`,
            3,
            { limbI, limbJ, pairDistance: dij },
        );
        step += 1;

        // Line 4: attach both under a new internal node.
        internalCount += 1;
        const fresh = `I${internalCount}`;
        order.push(fresh);
        parent.set(fresh, null);
        edgeLength.set(fresh, 0);
        state.set(fresh, "active");
        parent.set(bestI, fresh);
        parent.set(bestJ, fresh);
        edgeLength.set(bestI, limbI);
        edgeLength.set(bestJ, limbJ);
        state.set(bestI, "visited");
        state.set(bestJ, "visited");
        yield emit(
            `Attach ${bestI} and ${bestJ} under internal node ${fresh}.`,
            4,
            { internal: fresh, children: [bestI, bestJ] },
        );
        step += 1;

        // Line 5: replace the pair with reduced distances.
        const remaining = active.filter((k) => k !== bestI && k !== bestJ);
        for (const k of remaining) {
            const reduced = (distance(bestI, k) + distance(bestJ, k) - dij) / 2;
            table.set(key(fresh, k), Math.max(0, reduced));
        }
        active = [fresh, ...remaining];
        yield emit(
            `Replace ${bestI}, ${bestJ} by ${fresh}; the active set is now [${active.join(", ")}].`,
            5,
            { active: [...active], remaining: active.length },
        );
        step += 1;
    }

    for (const id of order) state.set(id, "sorted");
    let maxError = 0;
    for (let a = 0; a < labels.length; a += 1) {
        for (let b = a + 1; b < labels.length; b += 1) {
            const expected = cell(matrix, a, b);
            const actual = treeDistance(labels[a] ?? "", labels[b] ?? "");
            maxError = Math.max(maxError, Math.abs(expected - actual));
        }
    }
    yield emit(
        `Reconstruction complete with ${internalCount} internal nodes; largest distance error is ${maxError.toFixed(3)}.`,
        6,
        { additive: violations === 0, maxError, internalNodes: internalCount },
    );
}

const module: AlgorithmModule = {
    id: "buneman-tree-reconstruction",
    name: "Buneman Tree Reconstruction",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { labels: DEFAULT_LABELS, matrix: DEFAULT_MATRIX },
    visualType: "tree",
    run,
    pseudocode: [
        "read the leaf labels and the distance matrix D",
        "check the four-point condition on every leaf quartet",
        "find a cherry pair i, j with constant distance difference",
        "compute both limb lengths from D[i][j] and the difference",
        "attach i and j under a new internal node",
        "replace the pair by that node with reduced distances",
        "repeat until one node remains and return the tree",
    ],
    education: {
        intuition:
            "A tree metric is completely described by the distances between its leaves. If two leaves form a cherry, they share a parent, so from any third leaf their distance difference is constant. Peeling such a pair, giving it limbs, and shrinking it into its parent reduces the problem by one leaf until only the root is left.",
        invariants: [
            "Every active entry of the reduced table equals the distance between two points of the partially built tree.",
            "Each merge attaches two nodes that are adjacent to the same new internal node.",
            "The four-point condition is preserved by the reduction step.",
        ],
        correctness:
            "For an additive matrix the four-point condition guarantees that a pair with constant distance difference is a cherry. Solving D[i][j] = limbI + limbJ and D[i][k] - D[j][k] = limbI - limbJ gives the two limb lengths, and the reduced distance (D[i][k] + D[j][k] - D[i][j]) / 2 is exactly the distance from the new parent to k. Replacing the cherry by its parent therefore preserves all leaf distances, so by induction the final tree realizes the whole matrix.",
        complexityRationale:
            "Each of the n - 1 rounds tries O(n^2) pairs and, for each, scans O(n) other leaves, so the total is O(n^3) time. The shrunk table stores O(n^2) entries and the tree stores O(n) nodes.",
        uses: [
            "Building phylogenetic trees from evolutionary distances",
            "Validating that a similarity matrix is tree-like",
            "Hierarchical clustering with an exact tree metric",
        ],
        references: [
            "Buneman, A Note on the Metric Properties of Trees, Journal of Combinatorial Theory B 17 (1974)",
            "Semple and Steel, Phylogenetics, Oxford University Press, Chapter 7",
            "Felsenstein, Inferring Phylogenetics, Sinauer Associates, Chapter 11",
        ],
        workedExample:
            "For three leaves A, B, C with D[A][B] = 2, D[A][C] = 4, and D[B][C] = 4, the pair A, B has constant difference 0. Its limbs are 1 and 1, and the reduced distance to C is (4 + 4 - 2) / 2 = 3. The final tree is a center with A and B at distance 1 and C at distance 3.",
    },
};

export default module;
