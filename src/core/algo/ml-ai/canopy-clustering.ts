/**
 * canopy-clustering.ts - Canopy Pre-Clustering with Two Distance Thresholds
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Canopy clustering is a cheap first pass that groups nearby points before an
 * expensive method runs. It uses two radii: a loose radius that decides which
 * points join the current canopy, and a tight radius that removes points from
 * the pool of future canopy centers. Because the tight radius is smaller than
 * the loose one, canopies may overlap, which is exactly the intended behavior.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) distance evaluations in the worst case
 *   Space: O(n) for the availability flags plus the canopy membership
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every point is a node.
 *   - The current center is a pivot, tight members are sorted, members that
 *     are only within the loose radius are comparing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface CanopyInput {
    points?: Point[];
    loose?: number;
    tight?: number;
}

function squaredDistance(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

function makeEntities(
    points: Point[],
    center: number | null,
    looseMembers: number[],
    tightMembers: number[],
    covered: number[],
): VisualEntity[] {
    return points.map(([x, y], index) => {
        let state: EntityState = covered.includes(index) ? "path" : "unvisited";
        if (looseMembers.includes(index)) {
            state = "comparing";
        }
        if (tightMembers.includes(index)) {
            state = "sorted";
        }
        if (index === center) {
            state = "pivot";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: [x, y],
            state,
            x: 120 + x * 45,
            y: 120 + y * 45,
            width: 0,
            height: 0,
            metadata: { index, center: index === center },
        };
    });
}

/** The canopy clustering generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CanopyInput | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [0.8, 0.4],
        [-0.5, 0.7],
        [1.2, -0.3],
        [5, 5],
        [5.6, 5.2],
        [4.4, 5.5],
        [0, 6],
        [0.5, 6.4],
    ];
    const tight = typeof task.tight === "number" ? Math.max(0, task.tight) : 1.2;
    const loose = Math.max(tight, typeof task.loose === "number" ? task.loose : 2.6);

    const available = points.map((_point, index) => index);
    const canopies: number[][] = [];
    const covered: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(points, null, [], [], covered),
        edges: [],
        description: `Start with ${points.length} points available, loose radius ${loose.toFixed(2)}, tight radius ${tight.toFixed(2)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { loose, tight, canopies: [], center: -1 },
    };
    step += 1;

    while (available.length > 0) {
        yield {
            stepNumber: step,
            entities: makeEntities(points, null, [], [], covered),
            edges: [],
            description: `${available.length} point(s) still available to become centers.`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                loose,
                tight,
                canopies: canopies.map((c) => [...c]),
                available: [...available],
            },
        };
        step += 1;

        const center = available[0]!;
        yield {
            stepNumber: step,
            entities: makeEntities(points, center, [center], [center], covered),
            edges: [],
            description: `Point ${center} becomes the next canopy center.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { loose, tight, canopies: canopies.map((c) => [...c]), center },
        };
        step += 1;

        const looseMembers: number[] = [];
        const tightMembers: number[] = [];
        for (let index = 0; index < points.length; index += 1) {
            const distance = squaredDistance(points[index]!, points[center]!);
            if (distance <= loose * loose) {
                looseMembers.push(index);
            }
            if (distance <= tight * tight) {
                tightMembers.push(index);
            }
        }

        yield {
            stepNumber: step,
            entities: makeEntities(points, center, looseMembers, [], covered),
            edges: [],
            description: `Loose radius adds ${looseMembers.length} point(s) to canopy ${canopies.length}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { loose, tight, canopies: canopies.map((c) => [...c]), center, looseMembers },
        };
        step += 1;

        for (let i = available.length - 1; i >= 0; i -= 1) {
            if (tightMembers.includes(available[i]!)) {
                available.splice(i, 1);
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(points, center, looseMembers, tightMembers, covered),
            edges: [],
            description: `Tight radius removes ${tightMembers.length} point(s) from the center pool.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { loose, tight, canopies: canopies.map((c) => [...c]), center, tightMembers },
        };
        step += 1;

        canopies.push([center, ...looseMembers.filter((member) => member !== center)]);
        for (const member of looseMembers) {
            if (!covered.includes(member)) {
                covered.push(member);
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(points, center, looseMembers, tightMembers, covered),
            edges: [],
            description: `Record canopy ${canopies.length - 1} with members [${looseMembers.join(", ")}].`,
            codeLineNumber: 5,
            layout: "point",
            meta: { loose, tight, canopies: canopies.map((c) => [...c]), center },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(points, center, [], [], covered),
            edges: [],
            description: `Continue with ${available.length} point(s) that are outside every tight radius.`,
            codeLineNumber: 6,
            layout: "point",
            meta: {
                loose,
                tight,
                canopies: canopies.map((c) => [...c]),
                available: [...available],
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, null, [], [], covered),
        edges: [],
        description: `Done: ${canopies.length} overlapping canopy(ies): ${canopies.map((c) => `[${c.join(", ")}]`).join(" ")}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { loose, tight, canopies: canopies.map((c) => [...c]) },
    };
}

/** The canopy clustering module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Before running an expensive clustering algorithm, canopy clustering makes a cheap sketch of the data. A point becomes a center, everything close enough joins its canopy, and everything very close is barred from becoming another center. The gap between the two radii is what lets nearby canopies overlap while still preventing redundant centers.",
        invariants: [
            "Every canopy contains its center.",
            "A point that was within the tight radius of an earlier center never becomes a later center.",
            "Canopies are allowed to overlap because the loose radius is at least as large as the tight one.",
        ],
        correctness:
            "The procedure removes at least the center from the available set on every round, so it terminates after at most n rounds. Each recorded canopy is exactly the set of points within the loose radius of its center, and the union of canopies covers every point because each point is either a center or within the loose radius of one. Overlap is intentional and follows from loose being at least tight.",
        complexityRationale:
            "Each round scans all n points for distances, and there can be at most n rounds, so the worst case is O(n^2) distance computations. The availability list and membership arrays are O(n) each.",
        uses: [
            "Speeding up k-means and hierarchical clustering on large datasets",
            "Cheap near-duplicate grouping before exact matching",
            "Pre-partitioning text or image collections for later refinement",
        ],
        references: [
            "McCallum, Nigam, and Ungar, Efficient Clustering of High-Dimensional Data Sets with Application to Reference Matching, KDD 2000",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, Section 17, 2008",
        ],
        workedExample:
            "Three points near the origin and three near (5,5) with loose 2.6 and tight 1.2: the first center is point 0, its canopy covers the origin cluster, and the tight radius bars those points from becoming centers. The next center is a point near (5,5), which forms a second canopy, and the two canopies do not overlap.",
    },
    id: "canopy-clustering",
    name: "Canopy Clustering",
    category: "ml-ai",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.8, 0.4],
            [-0.5, 0.7],
            [1.2, -0.3],
            [5, 5],
            [5.6, 5.2],
            [4.4, 5.5],
            [0, 6],
            [0.5, 6.4],
        ],
        loose: 2.6,
        tight: 1.2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "mark every point as available for a center",
        "while an available point remains",
        "pick the first available point as the canopy center",
        "add every point within the loose radius to this canopy",
        "remove every point within the tight radius from the available set",
        "record the canopy membership",
        "continue with whatever points remain available",
        "done: report all overlapping canopies",
    ],
};

export default module;
