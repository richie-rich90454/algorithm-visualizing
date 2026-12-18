/**
 * non-dominated-sort.ts - Non-Dominated Sorting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a set of points scored on several objectives, non-dominated sorting
 * partitions them into Pareto fronts. A point p dominates q when p is no worse
 * on every objective and strictly better on at least one. Front 1 contains the
 * points that nothing dominates, front 2 the points that only front 1
 * dominates, and so on. This is the ranking step at the heart of the NSGA-II
 * evolutionary algorithm.
 *
 * The implementation below is the classic fast non-dominated sort: count how
 * many points dominate each point, record who each point dominates, then peel
 * off the zero-count layer and lower the counts of everything it dominated.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) pairwise dominance tests and O(n²) list work
 *   Space: O(n²) worst case for the dominance lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per point, labeled with its two objective values.
 *   - The pair under test is YELLOW (comparing), the dominated point PINK
 *     (highlight).
 *   - Points just assigned to a front turn GREEN (sorted).
 *   - A point whose domination count drops to zero flashes RED (swapped).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = readonly [number, number];

const FALLBACK: Point[] = [
    [1, 4],
    [2, 3],
    [3, 2],
    [4, 1],
    [1, 1],
    [3, 3],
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
        if (parsed.length >= 2) {
            return parsed;
        }
    }
    return FALLBACK.map((point) => [point[0], point[1]] as Point);
}

/** True when `a` is at least as good as `b` everywhere and better somewhere. */
function dominates(a: Point, b: Point): boolean {
    return a[0] <= b[0] && a[1] <= b[1] && (a[0] < b[0] || a[1] < b[1]);
}

function label(point: Point): string {
    return `(${point[0]}, ${point[1]})`;
}

function makeBars(
    points: Point[],
    fronts: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return points.map((point, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `(${point[0]},${point[1]})`,
        value: fronts[index] ?? 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, x: point[0], y: point[1], front: fronts[index] ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const points = readPoints(input);
    const n = points.length;
    const dominatedCount = new Array<number>(n).fill(0);
    const dominatesList: number[][] = Array.from({ length: n }, () => []);
    const fronts = new Array<number>(n).fill(0);

    let comparisons = 0;
    let step = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(points, fronts, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, fronts: [...fronts], frontCount: Math.max(...fronts) },
    });

    yield frame(new Map(), `${n} points, each scored on two objectives to minimize.`, 0);
    step += 1;

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const p = points[i];
            const q = points[j];
            if (p === undefined || q === undefined) {
                continue;
            }
            comparisons += 1;
            if (dominates(p, q)) {
                dominatesList[i]?.push(j);
                dominatedCount[j] = (dominatedCount[j] ?? 0) + 1;
                yield frame(
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [j, "highlight"],
                    ]),
                    `${label(p)} dominates ${label(q)}.`,
                    1,
                );
                step += 1;
            } else if (dominates(q, p)) {
                dominatesList[j]?.push(i);
                dominatedCount[i] = (dominatedCount[i] ?? 0) + 1;
                yield frame(
                    new Map<number, EntityState>([
                        [i, "highlight"],
                        [j, "comparing"],
                    ]),
                    `${label(q)} dominates ${label(p)}.`,
                    2,
                );
                step += 1;
            }
        }
    }

    let front = 1;
    let current: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if ((dominatedCount[i] ?? 0) === 0) {
            current.push(i);
        }
    }
    yield frame(
        new Map<number, EntityState>(current.map((index) => [index, "sorted"])),
        `Front ${front} starts with the ${current.length} point(s) nothing dominates.`,
        3,
    );
    step += 1;

    while (current.length > 0) {
        for (const index of current) {
            fronts[index] = front;
        }
        yield frame(
            new Map<number, EntityState>(current.map((index) => [index, "sorted"])),
            `Assigning front ${front} to ${current.map((index) => label(points[index] as Point)).join(", ")}.`,
            4,
        );
        step += 1;

        const next: number[] = [];
        for (const index of current) {
            for (const dominated of dominatesList[index] ?? []) {
                dominatedCount[dominated] = (dominatedCount[dominated] ?? 0) - 1;
                const ready = (dominatedCount[dominated] ?? 0) === 0;
                yield frame(
                    new Map<number, EntityState>([
                        [index, "comparing"],
                        [dominated, ready ? "swapped" : "active"],
                    ]),
                    `${label(points[index] as Point)} releases ${label(points[dominated] as Point)}; ${
                        ready
                            ? "it joins the next front."
                            : `${dominatedCount[dominated]} dominator(s) left.`
                    }`,
                    5,
                );
                step += 1;
                if (ready) {
                    next.push(dominated);
                }
            }
        }

        front += 1;
        current = next;
        if (current.length > 0) {
            yield frame(
                new Map<number, EntityState>(current.map((index) => [index, "active"])),
                `Front ${front} is ready with ${current.length} point(s).`,
                6,
            );
            step += 1;
        }
    }

    yield frame(
        new Map<number, EntityState>(points.map((_, index) => [index, "sorted"])),
        `Sorted into ${front - 1} Pareto front(s) after ${comparisons} dominance tests.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep every point that nothing beats as the first Pareto front, remove it, and repeat. A point that was only blocked by front 1 becomes available for front 2, so the fronts peel off one layer at a time.",
        invariants: [
            "After k fronts are assigned, every unassigned point is dominated by at least one point in an earlier front.",
            "If p dominates q then front(p) < front(q).",
            "Every point in front k is dominated by some point in front k-1, except front 1.",
        ],
        correctness:
            "A point enters the current front exactly when its domination count reaches zero, meaning no remaining point dominates it. Removing a front can only lower counts, never raise them, so each point is assigned once and the dominance order between fronts is preserved. Induction on k shows front k is exactly the k-th Pareto layer.",
        complexityRationale:
            "Every unordered pair is tested once, which is O(n²) dominance checks. Each dominance relation is stored and later traversed once, so the list work is also O(n²) worst case. Fronts themselves need only O(n) counters besides the lists.",
        uses: [
            "Ranking candidate solutions in multi-objective evolutionary algorithms such as NSGA-II",
            "Choosing Pareto-optimal designs in engineering trade-off studies",
            "Prioritizing items scored on cost, risk, and quality simultaneously",
        ],
        references: [
            "Deb, Pratap, Agarwal, and Meyarivan, A Fast and Elitist Multiobjective Genetic Algorithm: NSGA-II, IEEE Transactions on Evolutionary Computation, 2002",
            "Ehrgott, Multicriteria Optimization, 2nd edition, Springer, 2005",
        ],
        workedExample:
            "For (1,1), (2,3), (3,2), (1,4) minimizing both coordinates: (1,1) is no worse on both objectives and strictly better on at least one, so it dominates the other three and alone forms front 1. Removing it leaves (2,3), (3,2), and (1,4), which are mutually incomparable, so all three share front 2.",
    },
    id: "non-dominated-sort",
    name: "Non-Dominated Sorting",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: {
        points: [
            [1, 4],
            [2, 3],
            [3, 2],
            [4, 1],
            [1, 1],
            [3, 3],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize dominatedCount[p] ← 0 and dominates[p] ← empty for every point p",
        "for each unordered pair (p, q): if p dominates q then add q to dominates[p]",
        "else if q dominates p then dominatedCount[p] ← dominatedCount[p] + 1",
        "front ← 1; current ← every p with dominatedCount[p] = 0",
        "while current is not empty: assign front[p] ← front for all p in current",
        "for p in current and q in dominates[p]: dominatedCount[q] ← dominatedCount[q] - 1; if it hits 0 add q to next",
        "front ← front + 1; current ← next",
        "done: return front[p] for every point, where a smaller front is better",
    ],
};

export default module;
