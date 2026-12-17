/**
 * crowding-distance-sort.ts - Crowding Distance Sorting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Crowding distance measures how isolated a point is inside a Pareto front.
 * For each objective the points are ordered by that coordinate; the two
 * extremes receive an infinite distance, and every interior point gains the
 * gap between its neighbors divided by the objective's range. Summing over
 * objectives gives a density score, and ordering by that score keeps a
 * multi-objective search from collapsing onto one crowded region.
 *
 * This is the second ranking step of NSGA-II, applied here to a single front
 * of mutually non-dominated points.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m · n log n) for m objectives and n points (a sort per objective)
 *   Space: O(n) for the distances and one ordering
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per point, labeled with its coordinate pair; height is the
 *     crowding distance (boundary points are drawn at a capped height).
 *   - The point being updated is YELLOW (comparing).
 *   - The two neighbors used in the gap are PINK (highlight).
 *   - Boundary points and the final order turn GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = readonly [number, number];

const FALLBACK: Point[] = [
    [1, 5],
    [2, 4],
    [3, 3],
    [4, 2],
    [5, 1],
];

function readPoints(input: unknown): Point[] {
    const raw = (input as { points?: unknown } | null)?.points;
    if (Array.isArray(raw)) {
        const parsed: Point[] = [];
        for (const item of raw) {
            if (
                Array.isArray(item) &&
                item.length >= 2 &&
                typeof item[0] === "number" &&
                typeof item[1] === "number"
            ) {
                parsed.push([item[0], item[1]]);
            }
        }
        if (parsed.length >= 3) {
            return parsed;
        }
    }
    return FALLBACK.map((point) => [point[0], point[1]] as Point);
}

function makeBars(
    points: Point[],
    distance: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const finite = distance.filter((value) => Number.isFinite(value));
    const cap = finite.length > 0 ? Math.max(...finite) + 1 : 1;
    return points.map((point, index) => {
        const value = distance[index] ?? 0;
        const shown = Number.isFinite(value) ? value : cap;
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: Number.isFinite(value) ? value.toFixed(2) : "inf",
            value: Math.round(shown * 1000) / 1000,
            state: states.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                x: point[0],
                y: point[1],
                boundary: !Number.isFinite(value),
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const points = readPoints(input);
    const n = points.length;
    const distance = new Array<number>(n).fill(0);

    let step = 0;
    const rounded = (): number[] =>
        distance.map((value) => (Number.isFinite(value) ? Math.round(value * 1000) / 1000 : -1));

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(points, distance, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { crowding: rounded(), ...extra },
    });

    yield frame(new Map(), "Crowding distances start at zero for every point.", 0);
    step += 1;

    for (let objective = 0; objective < 2; objective += 1) {
        const order = points
            .map((_, index) => index)
            .sort((a, b) => {
                const pa = points[a] as Point;
                const pb = points[b] as Point;
                return pa[objective]! - pb[objective]! || a - b;
            });

        yield frame(
            new Map<number, EntityState>(order.map((index) => [index, "active"])),
            `Objective ${objective + 1}: ordered ${order.map((index) => `#${index}`).join(" < ")}.`,
            1,
            { objective: objective + 1 },
        );
        step += 1;

        const first = order[0] as number;
        const last = order[n - 1] as number;
        distance[first] = Number.POSITIVE_INFINITY;
        distance[last] = Number.POSITIVE_INFINITY;
        yield frame(
            new Map<number, EntityState>([
                [first, "sorted"],
                [last, "sorted"],
            ]),
            `The extreme points #${first} and #${last} get infinite distance.`,
            2,
            { objective: objective + 1 },
        );
        step += 1;

        const span = (points[last] as Point)[objective]! - (points[first] as Point)[objective]!;
        yield frame(
            new Map(),
            `Objective ${objective + 1} spans ${span}, used to normalize gaps.`,
            3,
            {
                objective: objective + 1,
                span: Math.round(span * 1000) / 1000,
            },
        );
        step += 1;

        if (span > 0) {
            for (let k = 1; k < n - 1; k += 1) {
                const index = order[k] as number;
                const previous = order[k - 1] as number;
                const next = order[k + 1] as number;
                const gap =
                    (points[next] as Point)[objective]! - (points[previous] as Point)[objective]!;
                distance[index] = (distance[index] ?? 0) + gap / span;
                yield frame(
                    new Map<number, EntityState>([
                        [index, "comparing"],
                        [previous, "highlight"],
                        [next, "highlight"],
                    ]),
                    `#${index} gains (${gap.toFixed(2)}) / ${span.toFixed(2)} from neighbors #${previous} and #${next}.`,
                    4,
                    { objective: objective + 1 },
                );
                step += 1;
            }
        }

        yield frame(new Map(), `Objective ${objective + 1} finished.`, 5, {
            objective: objective + 1,
        });
        step += 1;
    }

    const finalOrder = points
        .map((_, index) => index)
        .sort((a, b) => {
            const da = distance[a] ?? 0;
            const db = distance[b] ?? 0;
            if (da === db) {
                return a - b;
            }
            return db - da;
        });

    yield frame(
        new Map<number, EntityState>(finalOrder.map((index) => [index, "sorted"])),
        `Ordered by decreasing crowding distance: ${finalOrder.map((index) => `#${index}`).join(", ")}.`,
        6,
        { order: finalOrder.join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Inside a front, a point squeezed between close neighbors is less valuable than one sitting alone in an empty region. Crowding distance estimates that emptiness by adding up the normalized gaps to a point's neighbors on every objective, then sorts by the total.",
        invariants: [
            "The extremes of each objective always have infinite crowding distance.",
            "Adding a point can only change the distances of its immediate neighbors.",
            "A larger distance means a less crowded region of the front.",
        ],
        correctness:
            "For a fixed objective, the normalized neighbor gap is exactly the share of that objective's range a point leaves uncovered around itself. Summing independent objectives gives a density estimate that is monotone in isolation: spreading points apart increases their scores. Sorting by the score therefore visits the least crowded points first.",
        complexityRationale:
            "Each objective needs one comparison sort of n points, O(n log n), and one linear sweep, so m objectives cost O(m n log n). Storing the distances and one ordering is O(n).",
        uses: [
            "Preserving diversity in NSGA-II and other Pareto-based evolutionary algorithms",
            "Pruning a candidate archive down to a representative subset",
            "Ranking experimental designs that trade off several measured outcomes",
        ],
        references: [
            "Deb, Pratap, Agarwal, and Meyarivan, A Fast and Elitist Multiobjective Genetic Algorithm: NSGA-II, IEEE Transactions on Evolutionary Computation, 2002",
            "Coello Coello, Lamont, and van Veldhuizen, Evolutionary Algorithms for Solving Multi-Objective Problems, Springer, 2007",
        ],
        workedExample:
            "Take (1,5), (2,4), (3,3), (4,2), (5,1) minimizing both coordinates. On objective 1 the order is 0,1,2,3,4 with span 4: point 2 gains (4-2)/4 = 0.5, point 1 gains (3-1)/4 = 0.5, and so on. Objective 2 reverses the order with the same span, so point 2 again gains 0.5, for a total of 1.0, while points 0 and 4 are infinite at the extremes.",
    },
    id: "crowding-distance-sort",
    name: "Crowding Distance Sorting",
    category: "sorting",
    complexity: { time: "O(m · n log n)", space: "O(n)" },
    defaultInput: {
        points: [
            [1, 5],
            [2, 4],
            [3, 3],
            [4, 2],
            [5, 1],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "set distance[i] ← 0 for every point i of the front",
        "for each objective m: order the indices by coordinate m",
        "distance[first] ← ∞ and distance[last] ← ∞",
        "span ← max coordinate - min coordinate for this objective",
        "for k ← 1 to n-2: distance[order[k]] ← distance[order[k]] + (coord[k+1] - coord[k-1]) / span",
        "repeat for the next objective",
        "done: return the points ordered from least to most crowded",
    ],
};

export default module;
