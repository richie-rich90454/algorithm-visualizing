/**
 * citation-knn-multiple-instance.ts - Citation-kNN for Multiple-Instance Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In multiple-instance learning a training example is a bag of points with a
 * single label, and a bag is positive when at least one of its instances is
 * positive. Citation-kNN classifies a test bag without ever labeling its
 * instances: it finds the k nearest training bags (the references) and also
 * the training bags that rank the test bag among their own k nearest (the
 * citers). Both groups vote on the label.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(bags^2 * instances^2)
 *   Space: O(bags^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per training bag, showing its distance to the test bag.
 *   - Reference bags are pivots; citers use the sorted state.
 *   - Metadata carries the reference and citer index lists and the final vote.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Bag {
    points: Point[];
    label: number;
}

interface MilInput {
    bags: Bag[];
    testBag: Point[];
    k: number;
}

function pointDistance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Minimal Hausdorff distance: the closest pair of instances across two bags. */
export function bagDistance(left: Point[], right: Point[]): number {
    let best = Infinity;
    for (const a of left) {
        for (const b of right) {
            best = Math.min(best, pointDistance(a, b));
        }
    }
    return left.length === 0 || right.length === 0 ? Infinity : best;
}

function makeEntities(
    values: number[],
    references: Set<number>,
    citers: Set<number>,
    active: number,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "comparing";
        } else if (references.has(index)) {
            state = "pivot";
        } else if (citers.has(index)) {
            state = "sorted";
        } else {
            state = "visited";
        }
        return {
            id: `bag-${index}`,
            type: "bar",
            label: Number.isFinite(value) ? value.toFixed(3) : "inf",
            value: Number.isFinite(value) ? value : 0,
            state,
            x: index,
            y: 0,
            width: 1,
            height: Number.isFinite(value) ? value : 0,
            metadata: {
                index,
                value: Number.isFinite(value) ? value : -1,
                reference: references.has(index),
                citer: citers.has(index),
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<MilInput> | null) ?? {};
    const bags: Bag[] =
        Array.isArray(task.bags) && task.bags.length >= 3
            ? task.bags
            : [
                  {
                      points: [
                          [0, 0],
                          [0.3, 0.2],
                      ],
                      label: 1,
                  },
                  {
                      points: [
                          [0.2, 0.4],
                          [0.5, 0.1],
                      ],
                      label: 1,
                  },
                  {
                      points: [
                          [0.1, 0.1],
                          [0.4, 0.5],
                      ],
                      label: 1,
                  },
                  {
                      points: [
                          [3, 3],
                          [3.4, 3.2],
                      ],
                      label: 0,
                  },
                  {
                      points: [
                          [3.2, 2.8],
                          [3.6, 3.4],
                      ],
                      label: 0,
                  },
                  {
                      points: [
                          [2.9, 3.3],
                          [3.3, 2.9],
                      ],
                      label: 0,
                  },
              ];
    const testBag: Point[] =
        Array.isArray(task.testBag) && task.testBag.length > 0
            ? task.testBag
            : [
                  [0.25, 0.25],
                  [0.45, 0.35],
              ];
    const k = Math.max(
        1,
        Math.min(bags.length - 1, typeof task.k === "number" ? Math.floor(task.k) : 2),
    );
    const n = bags.length;

    const distances = bags.map((bag) => bagDistance(bag.points, testBag));
    const references = new Set<number>();
    const citers = new Set<number>();
    const citationCounts = new Array<number>(n).fill(0);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        values: number[],
        active: number,
    ): VisualFrame => {
        const votes = [...new Set([...references, ...citers])].map((index) =>
            bags[index]?.label === 1 ? 1 : -1,
        );
        const vote = votes.reduce((sum, value) => sum + value, 0);
        return {
            stepNumber: step,
            entities: makeEntities(values, references, citers, active),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                bags: n,
                k,
                references: [...references].join(","),
                citers: [...citers].join(","),
                citationCounts: citationCounts.join(","),
                vote,
                prediction: vote >= 0 ? 1 : 0,
            },
        };
    };

    yield emit("Given labeled bags, a test bag, and the neighborhood size k.", 0, distances, -1);
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const partial = distances.map((value, index) => (index <= i ? value : 0));
        yield emit(
            `Minimal Hausdorff distance from bag ${i} to the test bag is ${distances[i]?.toFixed(3)}.`,
            1,
            partial,
            i,
        );
        step += 1;
    }

    const ranked = distances
        .map((value, index) => ({ value, index }))
        .sort((a, b) => a.value - b.value || a.index - b.index);
    for (const entry of ranked.slice(0, k)) {
        references.add(entry.index);
    }
    yield emit(
        `The ${k} nearest bags are references: ${[...references].join(", ")}.`,
        2,
        distances,
        -1,
    );
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const others = [{ value: bagDistance(bags[i]?.points ?? [], testBag), index: -1 }];
        for (let j = 0; j < n; j += 1) {
            if (j !== i) {
                others.push({
                    value: bagDistance(bags[i]?.points ?? [], bags[j]?.points ?? []),
                    index: j,
                });
            }
        }
        others.sort((a, b) => a.value - b.value || a.index - b.index);
        const inNeighborhood = others.slice(0, k).some((entry) => entry.index === -1);
        if (inNeighborhood) {
            citers.add(i);
        }
        citationCounts[i] = others.slice(0, k).some((entry) => entry.index === -1) ? 1 : 0;
        yield emit(
            inNeighborhood
                ? `Bag ${i} cites the test bag among its ${k} nearest neighbors.`
                : `Bag ${i} does not cite the test bag.`,
            3,
            distances,
            i,
        );
        step += 1;
    }

    yield emit(
        `Citer set is ${citers.size === 0 ? "empty" : [...citers].join(", ")}.`,
        4,
        distances,
        -1,
    );
    step += 1;

    const votes = [...new Set([...references, ...citers])].map((index) =>
        bags[index]?.label === 1 ? 1 : -1,
    );
    const vote = votes.reduce((sum, value) => sum + value, 0);
    const voteValues = bags.map((bag, index) => {
        const weight = references.has(index) || citers.has(index) ? (bag.label === 1 ? 1 : -1) : 0;
        return weight;
    });
    yield emit(
        `Weighted vote is ${vote} from ${votes.length} participating bags.`,
        5,
        voteValues,
        -1,
    );
    step += 1;

    yield emit(`Predicted test label ${vote >= 0 ? 1 : 0}.`, 6, voteValues, -1);
}

const module: AlgorithmModule = {
    id: "citation-knn-multiple-instance",
    name: "Citation-kNN (Multiple-Instance Learning)",
    category: "ml-ai",
    complexity: { time: "O(bags^2 * instances^2)", space: "O(bags^2)" },
    defaultInput: {
        bags: [
            {
                points: [
                    [0, 0],
                    [0.3, 0.2],
                ],
                label: 1,
            },
            {
                points: [
                    [0.2, 0.4],
                    [0.5, 0.1],
                ],
                label: 1,
            },
            {
                points: [
                    [0.1, 0.1],
                    [0.4, 0.5],
                ],
                label: 1,
            },
            {
                points: [
                    [3, 3],
                    [3.4, 3.2],
                ],
                label: 0,
            },
            {
                points: [
                    [3.2, 2.8],
                    [3.6, 3.4],
                ],
                label: 0,
            },
            {
                points: [
                    [2.9, 3.3],
                    [3.3, 2.9],
                ],
                label: 0,
            },
        ],
        testBag: [
            [0.25, 0.25],
            [0.45, 0.35],
        ],
        k: 2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "given labeled bags of points and one test bag",
        "for each training bag compute the minimal Hausdorff distance to the test bag",
        "keep the k nearest training bags as references",
        "count how often each training bag places the test bag among its own k nearest",
        "keep the training bags with at least one citation as citers",
        "combine the labels of references and citers into a weighted vote",
        "predict the test label from the sign of the vote",
    ],
    education: {
        intuition:
            "A positive bag hides its positive instance, so comparing individual points to a bag label is misleading. Citation-kNN instead compares whole bags by the distance of their closest pair and lets two kinds of neighbors vote: bags close to the test bag, and bags that consider the test bag close to them.",
        invariants: [
            "The bag distance is symmetric and nonnegative.",
            "A bag is a reference exactly when its distance rank is at most k.",
            "A bag is a citer exactly when the test bag ranks in its own top k.",
        ],
        correctness:
            "The references are the k nearest neighbors in bag space and the citers are the bags for which the test bag is a nearest neighbor. Both relations are computed from the same symmetric distance matrix, so the vote aggregates all mutual neighborhood evidence. With a positive-definite instance distance the bag distance is a valid metric on bags, which makes the neighbor sets stable under small input perturbations.",
        complexityRationale:
            "Computing one bag distance costs the product of the two bag sizes. Citation counts compare every training bag with every other bag and with the test bag, so the total is quadratic in the number of bags and in the instances per bag. The distance matrix accounts for the O(bags^2) space.",
        uses: [
            "Drug activity prediction from molecule conformations",
            "Image classification with region-level features",
            "Weakly supervised text or audio tagging",
        ],
        references: [
            "Wang and Zucker, Solving Multiple-Instance Problem: A Lazy Learning Approach, ICML 2000",
            "Dietterich, Lathrop, and Lozano-Perez, Solving the Multiple Instance Problem with Axis-Parallel Rectangles, Artificial Intelligence 1997",
        ],
        workedExample:
            "Three positive bags near the origin and three negative bags near (3, 3) are given, with a test bag near the origin and k = 2. The two closest references are positive, and the positive bags also cite the test bag, so the vote is strongly positive and the prediction is 1.",
    },
};

export default module;
