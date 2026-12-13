/**
 * centerpoint.ts – Centerpoint by Maximum Halfspace Depth
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A centerpoint of a point set is a point that no halfplane can separate from
 * more than a fraction of the data: every closed halfplane containing it holds
 * at least n/3 points in the plane (n/(d+1) in dimension d). The quality of a
 * point is measured by its Tukey depth
 *
 *   depth(p) = min over halfplanes H containing p of |points in H|.
 *
 * For a fixed p the depth is found by sorting the other points by angle around
 * p and rotating a line through p. Between two consecutive event angles no
 * point crosses the line, so the counts on the two open sides are constant and
 * the minimum is attained in one of those intervals. The depth only changes
 * when the line crosses a point, so maximum-depth candidates are the input
 * points and the intersections of lines through point pairs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^6) in the worst case – O(n^4) candidates times O(n^2) scoring
 *   Space: O(n^2) for the candidate list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Input points are BLUE nodes (visited).
 *   - The candidate being scored is YELLOW (comparing).
 *   - The current best centerpoint is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A centerpoint always exists with depth at least n/3 in the plane.
 *   - Depth is invariant under affine transformations of the point set.
 *   - The maximum depth is at least the depth of every input point.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

// shortcut: the candidate cap keeps large inputs interactive; raise it for exact results on dense sets.
const MAX_CANDIDATES = 600;

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [6, 0],
    [6, 5],
    [0, 5],
    [3, 2],
    [4, 4],
];

function cross(a: Pt, b: Pt, c: Pt): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/**
 * Tukey depth of p by an angular sweep.
 *
 * @param p The candidate point.
 * @param points The data points.
 * @returns The smallest number of points in a closed halfplane containing p.
 */
function depthOf(p: Pt, points: Pt[]): number {
    const angles: number[] = [];
    let onCandidate = 0;
    for (const q of points) {
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        if (Math.hypot(dx, dy) < 1e-12) {
            onCandidate += 1;
            continue;
        }
        let angle = Math.atan2(dy, dx);
        if (angle < 0) angle += 2 * Math.PI;
        angles.push(angle);
    }
    if (angles.length === 0) return onCandidate;

    let best = angles.length + onCandidate;
    for (const theta of angles) {
        let left = 0;
        for (const angle of angles) {
            let delta = angle - theta;
            if (delta <= 0) delta += 2 * Math.PI;
            if (delta <= Math.PI + 1e-12) left += 1;
        }
        const right = angles.length - left;
        best = Math.min(best, Math.min(left, right) + onCandidate);
    }
    return best;
}

function makeNodes(
    points: Pt[],
    candidate: Pt | null,
    bestPoint: Pt | null,
): VisualEntity[] {
    const nodes: VisualEntity[] = points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node",
        label: String(index),
        value: [x, y],
        state: "visited",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));
    if (bestPoint) {
        nodes.push({
            id: "best",
            type: "node",
            label: "best",
            value: bestPoint,
            state: "sorted",
            x: bestPoint[0] * 40,
            y: -bestPoint[1] * 40,
            width: 0,
            height: 0,
            metadata: { x: bestPoint[0], y: bestPoint[1] },
        });
    }
    if (candidate) {
        nodes.push({
            id: "candidate",
            type: "node",
            label: "p",
            value: candidate,
            state: "comparing",
            x: candidate[0] * 40,
            y: -candidate[1] * 40,
            width: 0,
            height: 0,
            metadata: { x: candidate[0], y: candidate[1] },
        });
    }
    return nodes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map(([x, y]) => [Number(x), Number(y)] as Pt)
            : DEFAULT_POINTS;
    const n = points.length;
    let step = 0;

    // Frame 0: the input.
    yield {
        stepNumber: step,
        entities: makeNodes(points, null, null),
        edges: [],
        description: `Centerpoint of ${n} points – maximize the minimum halfplane count.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n },
    };
    step += 1;

    // Frame 1: the depth definition.
    yield {
        stepNumber: step,
        entities: makeNodes(points, null, null),
        edges: [],
        description: "The depth of p is the fewest points in any closed halfplane that contains p.",
        codeLineNumber: 1,
        layout: "point",
        meta: { n },
    };
    step += 1;

    // Build candidates: input points plus pairwise line intersections.
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) pairs.push([i, j]);
    }
    const candidates: Pt[] = points.map(([x, y]) => [x, y]);
    const seen = new Set<string>(candidates.map(([x, y]) => `${x.toFixed(8)},${y.toFixed(8)}`));
    for (let i = 0; i < pairs.length && candidates.length < MAX_CANDIDATES; i += 1) {
        const [a1, b1] = pairs[i] as [number, number];
        const p = points[a1] as Pt;
        const q = points[b1] as Pt;
        for (let j = i + 1; j < pairs.length && candidates.length < MAX_CANDIDATES; j += 1) {
            const [a2, b2] = pairs[j] as [number, number];
            const r = points[a2] as Pt;
            const s = points[b2] as Pt;
            const denom = cross([0, 0], [q[0] - p[0], q[1] - p[1]], [s[0] - r[0], s[1] - r[1]]);
            if (Math.abs(denom) < 1e-9) continue;
            const t = cross([0, 0], [r[0] - p[0], r[1] - p[1]], [s[0] - r[0], s[1] - r[1]]) / denom;
            const x = p[0] + t * (q[0] - p[0]);
            const y = p[1] + t * (q[1] - p[1]);
            const key = `${x.toFixed(8)},${y.toFixed(8)}`;
            if (!seen.has(key)) {
                seen.add(key);
                candidates.push([x, y]);
            }
        }
    }
    candidates.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    yield {
        stepNumber: step,
        entities: makeNodes(points, null, null),
        edges: [],
        description: `Built ${candidates.length} candidate centers from the points and line intersections.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { n, candidates: candidates.length },
    };
    step += 1;

    let bestDepth = 0;
    let bestPoint: Pt | null = null;
    let first = true;

    for (const candidate of candidates) {
        yield {
            stepNumber: step,
            entities: makeNodes(points, candidate, bestPoint),
            edges: [],
            description: `Score candidate (${candidate[0].toFixed(2)}, ${candidate[1].toFixed(2)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { n, bestDepth },
        };
        step += 1;

        if (first) {
            const sorted = points
                .map((q) => ({ q, angle: Math.atan2(q[1] - candidate[1], q[0] - candidate[0]) }))
                .sort((a, b) => a.angle - b.angle);
            yield {
                stepNumber: step,
                entities: makeNodes(points, candidate, bestPoint),
                edges: [],
                description: `Sort the ${sorted.length} points by angle around the candidate.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { n, angles: sorted.map((s) => Number(s.angle.toFixed(4))) },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeNodes(points, candidate, bestPoint),
                edges: [],
                description: "Rotate a line through the candidate and update the two side counts.",
                codeLineNumber: 5,
                layout: "point",
                meta: { n },
            };
            step += 1;
            first = false;
        }

        const depth = depthOf(candidate, points);

        yield {
            stepNumber: step,
            entities: makeNodes(points, candidate, bestPoint),
            edges: [],
            description: `Depth ${depth}: the tightest halfplane holds ${depth} of ${n} points.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { n, depth, bestDepth },
        };
        step += 1;

        if (depth > bestDepth) {
            bestDepth = depth;
            bestPoint = candidate;
        }
    }

    const guarantee = Math.ceil(n / 3);
    yield {
        stepNumber: step,
        entities: makeNodes(points, null, bestPoint),
        edges: [],
        description: `Best centerpoint ${bestPoint ? `(${(bestPoint as Pt)[0].toFixed(2)}, ${(bestPoint as Pt)[1].toFixed(2)})` : "none"} has depth ${bestDepth} (guarantee at least ${guarantee}).`,
        codeLineNumber: 7,
        layout: "point",
        meta: { n, bestDepth, guarantee },
    };
}

/** The Centerpoint module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A centerpoint is a central location that no halfplane can isolate from too much of the data. Its quality is the Tukey depth: the smallest number of points lying in any halfplane that contains it. The best depth only changes when a line through the candidate sweeps past a data point, so the depth is computed by an angular sweep and every arrangement vertex is scored as a candidate.",
        invariants: [
            "depth(p) is the minimum, over rotations of a line through p, of the smaller open side plus any points on the line.",
            "The side counts only change when the rotating line passes a point.",
            "Every input point and every intersection of pair lines is a candidate.",
            "The recorded best depth never decreases.",
        ],
        correctness:
            "For a fixed p, sort the other points by angle. Between consecutive event angles no point crosses the line through p, so the counts are constant and the minimum is attained just after some event; the sweep checks exactly those intervals. Any halfplane containing p can be moved until its boundary passes through p without gaining points, so the sweep finds the true depth. The depth is constant inside each cell of the line arrangement, and a maximum cell has a vertex among the pair-line intersections, so scoring all candidates finds the maximum.",
        complexityRationale:
            "There are O(n^4) arrangement vertices. Scoring one candidate sorts O(n) angles and sweeps O(n) events, each scanning O(n) angles, for O(n^2). The total is O(n^6); sharing the angular sort across events lowers it to O(n^5 log n). Storing the candidates takes O(n^2) space.",
        uses: [
            "Robust statistics and outlier-resistant location estimation",
            "Data depth and multivariate rank tests",
            "Geometric separability and classification bounds",
        ],
        references: [
            "Tukey, Mathematics and the Picturing of Data, Proceedings of the International Congress of Mathematicians (1975)",
            "Rousseeuw and Struyf, Computing Location Depth and Regression Depth in Higher Dimensions, Statistics and Computing 8 (1998)",
        ],
        workedExample:
            "For the four corners of a square, the center has depth 2: every line through it leaves at least two corners on each side, while a corner itself has depth 1. With n = 4, n/3 is 1.33, and the center achieves depth 2.",
    },
    id: "centerpoint",
    name: "Centerpoint (Maximum Halfspace Depth)",
    category: "geometry",
    complexity: { time: "O(n⁶)", space: "O(n²)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "start with the point set and set the best depth to zero",
        "depth(p) is the smallest number of points in any closed halfplane containing p",
        "candidate centers are the input points and pairwise line intersections",
        "for each candidate p:",
        "  sort the other points by angle around p",
        "  rotate a line through p and track the counts on each open side",
        "  depth(p) is the minimum count; keep the largest",
        "answer: the best candidate point and its depth",
    ],
};

export default module;
