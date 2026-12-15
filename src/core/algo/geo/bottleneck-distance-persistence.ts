/**
 * bottleneck-distance-persistence.ts - Bottleneck Distance Between Persistence Diagrams
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A persistence diagram is a multiset of points (birth, death), one per
 * topological feature. The bottleneck distance between two diagrams is the
 * smallest threshold at which their points can be paired up so that every
 * pair is within that threshold in the L-infinity norm:
 *
 *   d_B(A, B) = min over bijections pi of max_i ||A_i - B_pi(i)||_inf
 *
 * For a fixed threshold the question "is there such a pairing?" is a perfect
 * matching problem in a bipartite graph, so the distance is found by binary
 * searching the sorted list of candidate thresholds and testing each one with
 * augmenting paths. This module matches diagrams of equal cardinality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log(n^2) * n^3) - binary search over the matching
 *   Space: O(n^2) for the candidate list and matching
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Diagram A points are circles on the left, diagram B points on the right.
 *   - Allowed pairs at the current threshold are gray edges.
 *   - The matching is BLUE (path); the final threshold is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d_B(A, A) = 0 and d_B(A, B) = d_B(B, A).
 *   - d_B is at most the Hausdorff distance between the two point sets.
 *   - The answer is always one of the pairwise L-infinity distances.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type DiagramPoint = [number, number];

const SCALE = 60;

const DEFAULT_A: DiagramPoint[] = [
    [0, 2],
    [1, 3],
    [2, 5],
    [3, 4],
    [4, 6],
];

const DEFAULT_B: DiagramPoint[] = [
    [0.5, 2.5],
    [1.5, 3.5],
    [2.5, 5.5],
    [3.5, 4.5],
    [4.5, 6.5],
];

function sanitize(raw: unknown, fallback: DiagramPoint[]): DiagramPoint[] {
    if (!Array.isArray(raw)) return fallback;
    const cleaned = raw
        .filter((p): p is DiagramPoint => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map(([b, d]) => [b, Math.max(b, d)] as DiagramPoint);
    return cleaned.length > 0 ? cleaned : fallback;
}

function distance(a: DiagramPoint, b: DiagramPoint): number {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
}

/** Kuhn's augmenting-path matching on the threshold graph. */
function augment(
    ai: number,
    threshold: number,
    diagramA: DiagramPoint[],
    diagramB: DiagramPoint[],
    matchA: number[],
    matchB: number[],
    visited: boolean[],
): boolean {
    for (let bj = 0; bj < diagramB.length; bj += 1) {
        if (visited[bj] || distance(diagramA[ai] as DiagramPoint, diagramB[bj] as DiagramPoint) > threshold) continue;
        visited[bj] = true;
        const previous = matchB[bj] ?? -1;
        if (previous === -1 || augment(previous, threshold, diagramA, diagramB, matchA, matchB, visited)) {
            matchA[ai] = bj;
            matchB[bj] = ai;
            return true;
        }
    }
    return false;
}

function feasible(
    threshold: number,
    diagramA: DiagramPoint[],
    diagramB: DiagramPoint[],
): { ok: boolean; matchA: number[]; history: Array<{ ai: number; matchA: number[] }> } {
    const matchA = new Array<number>(diagramA.length).fill(-1);
    const matchB = new Array<number>(diagramB.length).fill(-1);
    const history: Array<{ ai: number; matchA: number[] }> = [];
    let ok = true;
    for (let ai = 0; ai < diagramA.length; ai += 1) {
        const visited = new Array<boolean>(diagramB.length).fill(false);
        const found = augment(ai, threshold, diagramA, diagramB, matchA, matchB, visited);
        history.push({ ai, matchA: [...matchA] });
        if (!found) {
            ok = false;
            break;
        }
    }
    return { ok, matchA, history };
}

/**
 * The bottleneck distance generator.
 *
 * @param input `{ a, b }` - two equal-size lists of [birth, death] points.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: DiagramPoint[]; b?: DiagramPoint[] } | null) ?? {};
    const diagramA = sanitize(task.a, DEFAULT_A);
    const diagramB = sanitize(task.b, DEFAULT_B);
    let step = 0;

    const pointNodes = (): VisualEntity[] => [
        ...diagramA.map(([birth, death], index) => ({
            id: `A-${index}`,
            type: "node" as const,
            label: `A${index}`,
            value: [birth, death] as [number, number],
            state: "sorted" as EntityState,
            x: birth * SCALE,
            y: -death * SCALE,
            width: 0,
            height: 0,
            metadata: { birth, death, side: "A", index },
        })),
        ...diagramB.map(([birth, death], index) => ({
            id: `B-${index}`,
            type: "node" as const,
            label: `B${index}`,
            value: [birth, death] as [number, number],
            state: "sorted" as EntityState,
            x: (birth + 0.2) * SCALE,
            y: -death * SCALE,
            width: 0,
            height: 0,
            metadata: { birth, death, side: "B", index },
        })),
    ];

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        edges: VisualFrame["edges"] = [],
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: pointNodes().map((entity) => ({ ...entity, state: states.get(entity.id) ?? entity.state })),
        edges,
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield frame(0, `Place ${diagramA.length} points of A and ${diagramB.length} of B in the birth-death plane.`, {
        sizeA: diagramA.length,
        sizeB: diagramB.length,
    });

    const equalSize = diagramA.length === diagramB.length && diagramA.length > 0;

    const candidates = new Set<number>([0]);
    for (const a of diagramA) for (const b of diagramB) candidates.add(distance(a, b));
    const sorted = [...candidates].sort((u, v) => u - v);

    yield frame(1, "Candidate thresholds are every pairwise L-infinity distance; the answer must be one of them.", {
        candidates: sorted.length,
        smallest: sorted[0] ?? 0,
        largest: sorted[sorted.length - 1] ?? 0,
    });

    if (!equalSize) {
        yield frame(
            6,
            "This module matches two diagrams of equal nonzero cardinality; pad one diagram with diagonal points first.",
            { answer: null },
        );
        return;
    }

    let lo = 0;
    let hi = sorted.length - 1;
    let best = hi;

    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const threshold = sorted[mid] ?? 0;

        yield frame(2, `Probe threshold ${threshold.toFixed(3)} at index ${mid} of ${sorted.length} candidates.`, {
            mid,
            threshold,
            lo,
            hi,
        });

        const allowedEdges: VisualFrame["edges"] = [];
        for (let ai = 0; ai < diagramA.length; ai += 1) {
            for (let bj = 0; bj < diagramB.length; bj += 1) {
                if (distance(diagramA[ai] as DiagramPoint, diagramB[bj] as DiagramPoint) <= threshold) {
                    allowedEdges.push({
                        id: `e-${ai}-${bj}`,
                        sourceId: `A-${ai}`,
                        targetId: `B-${bj}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        yield frame(3, `At threshold ${threshold.toFixed(3)} there are ${allowedEdges.length} allowed pairings.`, {
            threshold,
            allowed: allowedEdges.length,
        }, allowedEdges);

        const result = feasible(threshold, diagramA, diagramB);

        for (const attempt of result.history) {
            const matchingEdges: VisualFrame["edges"] = [];
            attempt.matchA.forEach((bj, ai) => {
                if (bj >= 0) {
                    matchingEdges.push({
                        id: `m-${ai}-${bj}`,
                        sourceId: `A-${ai}`,
                        targetId: `B-${bj}`,
                        label: "",
                        state: "path",
                        directed: false,
                    });
                }
            });
            yield frame(
                4,
                `Augment from A${attempt.ai}: the alternating path ${result.ok || attempt.ai < (result.history.length - 1) ? "succeeds" : "gets stuck"}.`,
                { ai: attempt.ai, matched: attempt.matchA.filter((value) => value >= 0).length },
                matchingEdges,
            );
        }

        if (result.ok) {
            best = mid;
            hi = mid - 1;
            yield frame(5, `A perfect pairing exists at ${threshold.toFixed(3)}, so lower the upper bound.`, {
                threshold,
                feasible: true,
                lo,
                hi,
            });
        } else {
            lo = mid + 1;
            yield frame(5, `No perfect pairing at ${threshold.toFixed(3)}, so raise the lower bound.`, {
                threshold,
                feasible: false,
                lo,
                hi,
            });
        }
    }

    const answer = sorted[best] ?? 0;
    const final = feasible(answer, diagramA, diagramB);
    yield frame(6, `Done: the smallest feasible threshold is the bottleneck distance ${answer.toFixed(3)}.`, {
        answer,
        matching: final.matchA,
    }, final.matchA.flatMap((bj, ai) =>
        bj >= 0
            ? [{ id: `f-${ai}-${bj}`, sourceId: `A-${ai}`, targetId: `B-${bj}`, label: "", state: "sorted" as EntityState, directed: false }]
            : [],
    ));
}

const module: AlgorithmModule = {
    id: "bottleneck-distance-persistence",
    name: "Bottleneck Distance",
    category: "geometry",
    complexity: { time: "O(n^3 log n)", space: "O(n^2)" },
    defaultInput: { a: DEFAULT_A, b: DEFAULT_B },
    visualType: "graph",
    run,
    pseudocode: [
        "given two persistence diagrams of equal size",
        "collect every pairwise L-infinity distance as a candidate threshold",
        "binary search the sorted candidates",
        "at a candidate threshold build the graph of pairs within it",
        "look for a perfect matching with augmenting paths",
        "if a matching exists lower the upper bound, else raise the lower bound",
        "done: the smallest threshold that still matches is the bottleneck distance",
    ],
    education: {
        intuition:
            "Persistence diagrams are point clouds, and we want to know whether two of them describe the same shape up to noise. The bottleneck distance is the strictest natural measure: pair every point of one diagram with a point of the other, and score a pairing by its worst pair. The best score over all pairings is the distance, so small noise moves the answer by at most the noise size.",
        invariants: [
            "For a fixed threshold, a pairing exists exactly when the threshold graph has a perfect matching.",
            "If a threshold is feasible then every larger threshold is feasible, which makes binary search valid.",
            "The final answer is the smallest feasible candidate, hence an actual pairwise distance.",
            "The matching found at the answer pairs each A point with a distinct B point.",
        ],
        correctness:
            "Feasibility is monotone in the threshold because the edge set only grows, so binary search finds the minimum feasible candidate. Kuhn's augmenting-path search returns a maximum matching, and a matching saturating every A point is a perfect matching for equal-size diagrams. Therefore a probe reports feasible exactly when some bijection keeps every pair within the threshold, and the least such threshold equals the minimum over bijections of the maximum pair distance.",
        complexityRationale:
            "There are at most n^2 pairwise distances, so the binary search runs O(log n) rounds. Each round runs up to n augmentations, and one augmentation visits at most n right vertices and tries at most n edges each time, giving O(n^3) per round. Storing the distance list and the matching arrays costs O(n^2).",
        uses: [
            "Comparing topological signatures of shapes and point clouds",
            "Stability analysis of persistent homology under noise",
            "Model selection in topological data analysis",
            "Verifying that two filtrations produce equivalent barcodes",
        ],
        references: [
            "Edelsbrunner, H. and Harer, J., Computational Topology: An Introduction, American Mathematical Society, 2010",
            "Cohen-Steiner, D., Edelsbrunner, H., and Harer, J., 'Stability of persistence diagrams', Discrete & Computational Geometry 37, 2007",
            "Kerber, M., Morozov, D., and Nigmetov, A., 'Geometry helps to compare persistence diagrams', ACM Journal of Experimental Algorithmics 22, 2017",
        ],
        workedExample:
            "Take A = (0,2), (1,3) and B = (0.5,2.5), (1.5,3.5). The four pairwise L-infinity distances are all 0.5, so the answer is 0.5: matching A0 with B0 and A1 with B1 keeps every pair at 0.5, and no smaller threshold admits any edge at all.",
    },
};

export default module;
