/**
 * co-training.ts - Co-Training with Two Views
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Co-training exploits two conditionally independent views of the same
 * example, such as a document's title and its body. Two classifiers are
 * trained, one per view, each on its own small labeled set. Every round, each
 * classifier labels its most confident unlabeled example and hands it to the
 * other classifier as extra training data. A pseudo-label is useful precisely
 * because it was produced from a different, independent view.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * n * classes) for n examples
 *   Space: O(n) for the two labeled sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One node per example at (view1, view2).
 *   - Green nodes are labeled in both sets, yellow in one, gray in neither.
 *   - Meta records the class means and the examples picked each round.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CoTrainingInput {
    view1?: number[];
    view2?: number[];
    labels?: number[];
    rounds?: number;
}

const CLASSES = [0, 1];

/** Mean feature value of each class among the labeled indices of one view. */
export function classMeans(values: number[], labels: number[], labeled: Set<number>): number[] {
    return CLASSES.map((cls) => {
        let sum = 0;
        let count = 0;
        for (const index of labeled) {
            if ((labels[index] ?? 0) === cls) {
                sum += values[index] ?? 0;
                count += 1;
            }
        }
        return count === 0 ? 0.5 : sum / count;
    });
}

/** Nearest-mean prediction for one value. */
export function predict(value: number, means: number[]): number {
    const d0 = Math.abs(value - (means[0] ?? 0));
    const d1 = Math.abs(value - (means[1] ?? 0));
    return d0 <= d1 ? 0 : 1;
}

/** The unlabeled example with the smallest margin, or -1 when none remain. */
function mostConfident(
    values: number[],
    labels: number[],
    labeled: Set<number>,
    consumed: Set<number>,
    means: number[],
): number {
    let best = -1;
    let bestMargin = Infinity;
    values.forEach((value, index) => {
        if (labeled.has(index) || consumed.has(index)) {
            return;
        }
        const margin = Math.abs(
            Math.abs(value - (means[0] ?? 0)) - Math.abs(value - (means[1] ?? 0)),
        );
        if (margin < bestMargin) {
            bestMargin = margin;
            best = index;
        }
    });
    return best;
}

function makeNodes(
    view1: number[],
    view2: number[],
    labels: number[],
    labeled1: Set<number>,
    labeled2: Set<number>,
    active: number,
): VisualEntity[] {
    return view1.map((x, index) => {
        const inBoth = labeled1.has(index) && labeled2.has(index);
        const inOne = labeled1.has(index) || labeled2.has(index);
        let state: EntityState = "unvisited";
        if (index === active) {
            state = "active";
        } else if (inBoth) {
            state = "sorted";
        } else if (inOne) {
            state = "highlight";
        }
        return {
            id: `sample-${index}`,
            type: "node",
            label: (labels[index] ?? -1) >= 0 ? `${labels[index]}` : "?",
            value: [x, view2[index] ?? 0],
            state,
            x,
            y: view2[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { index, inView1: labeled1.has(index), inView2: labeled2.has(index) },
        };
    });
}

/** The co-training generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CoTrainingInput | null) ?? {};
    const view1: number[] = task.view1 ?? [1, 1.4, 1.9, 4.8, 5.2, 5.7, 2.2, 4.5, 3.4, 3.6];
    const view2: number[] = task.view2 ?? [2.1, 1.8, 2.4, 5.1, 4.7, 5.5, 4.9, 1.6, 3.5, 3.2];
    const labels: number[] = task.labels ?? [0, 0, 0, 1, 1, 1, -1, -1, -1, -1];
    const rounds = Math.min(
        1000,
        Math.max(0, typeof task.rounds === "number" ? Math.floor(task.rounds) : 2),
    );
    const n = Math.min(view1.length, view2.length, labels.length);

    const labeled1 = new Set<number>();
    const labeled2 = new Set<number>();
    const consumed = new Set<number>();
    for (let i = 0; i < n; i += 1) {
        if ((labels[i] ?? -1) >= 0) {
            labeled1.add(i);
            labeled2.add(i);
        }
    }

    const baseMeta = { view1, view2, labels };
    let step = 0;
    let means1 = classMeans(view1, labels, labeled1);
    let means2 = classMeans(view2, labels, labeled2);

    yield {
        stepNumber: step,
        entities: makeNodes(view1, view2, labels, labeled1, labeled2, -1),
        edges: [],
        description: `Start with ${labeled1.size} labeled examples and ${n - labeled1.size} unlabeled ones.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            ...baseMeta,
            round: 0,
            labeled1: [...labeled1],
            labeled2: [...labeled2],
            means1,
            means2,
            picked1: -1,
            picked2: -1,
        },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        means1 = classMeans(view1, labels, labeled1);
        yield {
            stepNumber: step,
            entities: makeNodes(view1, view2, labels, labeled1, labeled2, -1),
            edges: [],
            description: `Round ${round + 1}: view 1 class means are ${means1.map((m) => m.toFixed(2)).join(" and ")}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                ...baseMeta,
                round,
                labeled1: [...labeled1],
                labeled2: [...labeled2],
                means1,
                means2,
                picked1: -1,
                picked2: -1,
            },
        };
        step += 1;

        means2 = classMeans(view2, labels, labeled2);
        yield {
            stepNumber: step,
            entities: makeNodes(view1, view2, labels, labeled1, labeled2, -1),
            edges: [],
            description: `View 2 class means are ${means2.map((m) => m.toFixed(2)).join(" and ")}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                ...baseMeta,
                round,
                labeled1: [...labeled1],
                labeled2: [...labeled2],
                means1,
                means2,
                picked1: -1,
                picked2: -1,
            },
        };
        step += 1;

        const picked1 = mostConfident(view1, labels, labeled1, consumed, means1);
        let pseudo1 = -1;
        if (picked1 >= 0) {
            pseudo1 = predict(view1[picked1] ?? 0, means1);
            labeled2.add(picked1);
            consumed.add(picked1);
        }
        yield {
            stepNumber: step,
            entities: makeNodes(view1, view2, labels, labeled1, labeled2, picked1),
            edges: [],
            description:
                picked1 >= 0
                    ? `View 1 is most confident about example ${picked1}; it labels it ${pseudo1} for view 2.`
                    : "View 1 has no unlabeled example left to label.",
            codeLineNumber: 3,
            layout: "point",
            meta: {
                ...baseMeta,
                round,
                labeled1: [...labeled1],
                labeled2: [...labeled2],
                means1,
                means2,
                picked1,
                picked2: -1,
            },
        };
        step += 1;

        const picked2 = mostConfident(view2, labels, labeled2, consumed, means2);
        let pseudo2 = -1;
        if (picked2 >= 0) {
            pseudo2 = predict(view2[picked2] ?? 0, means2);
            labeled1.add(picked2);
            consumed.add(picked2);
        }
        yield {
            stepNumber: step,
            entities: makeNodes(view1, view2, labels, labeled1, labeled2, picked2),
            edges: [],
            description:
                picked2 >= 0
                    ? `View 2 is most confident about example ${picked2}; it labels it ${pseudo2} for view 1.`
                    : "View 2 has no unlabeled example left to label.",
            codeLineNumber: 4,
            layout: "point",
            meta: {
                ...baseMeta,
                round,
                labeled1: [...labeled1],
                labeled2: [...labeled2],
                means1,
                means2,
                picked1,
                picked2,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(view1, view2, labels, labeled1, labeled2, -1),
            edges: [],
            description: `End of round ${round + 1}: view 1 holds ${labeled1.size} labels, view 2 holds ${labeled2.size}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                ...baseMeta,
                round,
                labeled1: [...labeled1],
                labeled2: [...labeled2],
                means1,
                means2,
                picked1,
                picked2,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(view1, view2, labels, labeled1, labeled2, -1),
        edges: [],
        description:
            "Done: both views now train on their original labels plus the labels passed by the other view.",
        codeLineNumber: 6,
        layout: "point",
        meta: {
            ...baseMeta,
            round: rounds,
            labeled1: [...labeled1],
            labeled2: [...labeled2],
            means1,
            means2,
            picked1: -1,
            picked2: -1,
        },
    };
}

/** The co-training module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If two people look at the same object through different lenses, each can teach the other what the other missed. Co-training does that with two feature views: a classifier that is sure about an example in one view supplies a label that the other view can learn from, and vice versa. The views must disagree often enough to be informative but agree often enough to be right.",
        invariants: [
            "Each labeled set only grows; no index is ever removed.",
            "A newly labeled example came from that view's unlabeled pool.",
            "The class means are recomputed from the current labeled set of the matching view.",
        ],
        correctness:
            "Under conditional independence of the two views and a PAC learnable base classifier, pseudo-labels passed between views reduce the error bound of the combined hypothesis, which is the original Blum and Mitchell argument. The implementation makes the bookkeeping explicit: each round each view picks the smallest-margin example, predicts its class by nearest mean, and inserts it into the other view's set. Because the sets are monotone, the process terminates after the requested rounds or when nothing is left to label.",
        complexityRationale:
            "Each round scans all n examples in both views to compute means and margins, and there are a constant number of classes, so the total is O(rounds * n). Only the two labeled sets and the arrays are stored, giving O(n) space.",
        uses: [
            "Semi-supervised text classification with title and body views",
            "Web page classification from page text and hyperlinks",
            "Any domain with two cheap, partly independent representations",
        ],
        references: [
            "Blum and Mitchell, Combining Labeled and Unlabeled Data with Co-Training, COLT 1998",
            "Zhu, Semi-Supervised Learning Literature Survey, 2005",
        ],
        workedExample:
            "Two labeled points per class set the initial means. A point that sits almost exactly between the two view-1 means has the smallest margin, so view 1 labels it and adds it to view 2's set. View 2 then returns the favor with its own most confident point, and the sets grow by two per round.",
    },
    id: "co-training",
    name: "Co-Training",
    category: "ml-ai",
    complexity: { time: "O(rounds * n)", space: "O(n)" },
    defaultInput: {
        view1: [1, 1.4, 1.9, 4.8, 5.2, 5.7, 2.2, 4.5, 3.4, 3.6],
        view2: [2.1, 1.8, 2.4, 5.1, 4.7, 5.5, 4.9, 1.6, 3.5, 3.2],
        labels: [0, 0, 0, 1, 1, 1, -1, -1, -1, -1],
        rounds: 2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "begin with a few labeled examples in each view",
        "train a nearest-mean classifier on view 1's labeled examples",
        "train a nearest-mean classifier on view 2's labeled examples",
        "let view 1 label its most confident unlabeled example for view 2",
        "let view 2 label its most confident unlabeled example for view 1",
        "add the new labels and repeat for the given rounds",
        "done: return the enlarged labeled sets",
    ],
};

export default module;
