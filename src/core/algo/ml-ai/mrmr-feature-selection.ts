/**
 * mrmr-feature-selection.ts - Minimum Redundancy Maximum Relevance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * mRMR chooses a small set of features that are each informative about the
 * label but not informative about one another. Relevance is the mutual
 * information between a feature and the label; redundancy is the average
 * mutual information between a candidate and the features already chosen.
 * Greedily taking the feature with the largest relevance minus redundancy
 * avoids picking five near-copies of the same signal.
 *
 * Features are treated as categorical integer codes, so mutual information is
 * estimated exactly from contingency counts with no binning choices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * d * n) for k picks, d features, and n samples
 *   Space: O(d) for the per-feature tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature shows its relevance, redundancy, or score.
 *   - Chosen features are marked sorted; the current winner is highlighted.
 *   - Meta carries the full relevance, redundancy, and score vectors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Empirical mutual information in bits between two categorical vectors. */
function mutualInformation(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    if (n === 0) {
        return 0;
    }
    const joint = new Map<string, number>();
    const countA = new Map<number, number>();
    const countB = new Map<number, number>();
    for (let i = 0; i < n; i += 1) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        joint.set(`${x}:${y}`, (joint.get(`${x}:${y}`) ?? 0) + 1);
        countA.set(x, (countA.get(x) ?? 0) + 1);
        countB.set(y, (countB.get(y) ?? 0) + 1);
    }
    let mi = 0;
    for (const [key, jointCount] of joint) {
        const [xText, yText] = key.split(":");
        const x = Number(xText);
        const y = Number(yText);
        const pxy = jointCount / n;
        const px = (countA.get(x) ?? 0) / n;
        const py = (countB.get(y) ?? 0) / n;
        if (pxy > 0 && px > 0 && py > 0) {
            mi += pxy * Math.log2(pxy / (px * py));
        }
    }
    return mi;
}

/** Transpose a sample-by-feature table into feature columns. */
function columns(data: number[][]): number[][] {
    const width = data.reduce((max, row) => Math.max(max, row.length), 0);
    const result: number[][] = [];
    for (let f = 0; f < width; f += 1) {
        result.push(data.map((row) => row[f] ?? 0));
    }
    return result;
}

function makeEntities(values: number[], selected: number[], active: number): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (selected.includes(index)) {
            state = "sorted";
        } else if (index === active) {
            state = "highlight";
        }
        return {
            id: `feature-${index}`,
            type: "bar" as const,
            label: `f${index}=${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, selected: selected.includes(index) },
        };
    });
}

/** The mRMR feature selection generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { data?: number[][]; labels?: number[]; k?: number } | null) ?? {};
    const data: number[][] = Array.isArray(task.data) && task.data.length > 0
        ? task.data.filter((row): row is number[] => Array.isArray(row) && row.every((v) => typeof v === "number"))
        : [
              [0, 0, 1, 2],
              [0, 1, 1, 2],
              [0, 0, 2, 2],
              [0, 1, 2, 2],
              [1, 0, 1, 1],
              [1, 1, 1, 0],
              [1, 0, 2, 1],
              [1, 1, 2, 0],
              [2, 0, 1, 0],
              [2, 1, 1, 1],
              [2, 0, 2, 0],
              [2, 1, 2, 1],
          ];
    const labels: number[] = Array.isArray(task.labels) && task.labels.length === data.length
        ? task.labels.map((value) => (typeof value === "number" ? value : 0))
        : [0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1];
    const features = columns(data);
    const k = Math.max(1, Math.min(typeof task.k === "number" ? Math.floor(task.k) : 3, features.length));

    const relevance = features.map((column) => mutualInformation(column, labels));
    const selected: number[] = [];
    const redundancy = new Array<number>(features.length).fill(0);
    const score = relevance.slice();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(relevance, selected, -1),
        edges: [],
        description: `Computed relevance for ${features.length} features against the label with ${data.length} samples.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "relevance", relevance: relevance.map((v) => Number(v.toFixed(6))) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(relevance, selected, -1),
        edges: [],
        description: "The selected set starts empty, so every candidate is still available.",
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "initialize", selected: [], relevance: relevance.map((v) => Number(v.toFixed(6))) },
    };
    step += 1;

    for (let pick = 0; pick < k; pick += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(relevance, selected, -1),
            edges: [],
            description: `Selection round ${pick + 1} of ${k} with ${selected.length} feature(s) already chosen.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "round", round: pick + 1, selected: [...selected] },
        };
        step += 1;

        const candidates = features.map((_column, index) => index).filter((index) => !selected.includes(index));
        for (const index of candidates) {
            if (selected.length === 0) {
                redundancy[index] = 0;
                continue;
            }
            let total = 0;
            for (const other of selected) {
                total += mutualInformation(features[index] ?? [], features[other] ?? []);
            }
            redundancy[index] = total / selected.length;
        }
        yield {
            stepNumber: step,
            entities: makeEntities(redundancy, selected, -1),
            edges: [],
            description: selected.length === 0
                ? "No features selected yet, so every redundancy is zero."
                : `Averaged mutual information between each candidate and the ${selected.length} chosen feature(s).`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "redundancy", round: pick + 1, redundancy: redundancy.map((v) => Number(v.toFixed(6))) },
        };
        step += 1;

        let best = -1;
        let bestScore = -Infinity;
        for (const index of candidates) {
            score[index] = (relevance[index] ?? 0) - (redundancy[index] ?? 0);
            if ((score[index] ?? -Infinity) > bestScore) {
                bestScore = score[index] ?? -Infinity;
                best = index;
            }
        }
        yield {
            stepNumber: step,
            entities: makeEntities(score, selected, best),
            edges: [],
            description: `Scores are relevance minus redundancy; feature ${best} wins with ${bestScore.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { phase: "score", round: pick + 1, best, score: score.map((v) => Number(v.toFixed(6))) },
        };
        step += 1;

        if (best < 0) {
            break;
        }
        selected.push(best);
        yield {
            stepNumber: step,
            entities: makeEntities(score, selected, best),
            edges: [],
            description: `Added feature ${best} to the selected set with score ${bestScore.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { phase: "select", round: pick + 1, best, selected: [...selected], score: bestScore },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(relevance, selected, -1),
        edges: [],
        description: `Selected features in order: ${selected.join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phase: "done",
            k,
            selected: [...selected],
            relevance: relevance.map((v) => Number(v.toFixed(6))),
            redundancy: redundancy.map((v) => Number(v.toFixed(6))),
            score: score.map((v) => Number(v.toFixed(6))),
        },
    };
}

/** The mRMR feature selection module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A good feature set is a panel of witnesses who each know something about the answer but did not rehearse the same story. Relevance measures how much a feature tells you about the label on its own. Redundancy measures how much a feature merely repeats a witness you already chose. mRMR keeps the witness with the best trade-off, round after round.",
        invariants: [
            "The selected set never contains a duplicate feature.",
            "Relevance is fixed for each feature and depends only on that feature and the label.",
            "The redundancy of a candidate is the average mutual information with every already-selected feature.",
        ],
        correctness:
            "Mutual information is nonnegative and equals zero exactly when the two variables are independent, so the redundancy penalty is zero for a candidate independent of the chosen set and grows as it duplicates them. At each round the greedy rule evaluates the exact objective relevance minus average redundancy for every remaining candidate and takes its maximum, so the returned sequence is the greedy optimum of the mRMR criterion. Greedy is not guaranteed to find the globally best subset, which is a known limitation of the criterion rather than of the implementation.",
        complexityRationale:
            "Each mutual information evaluation scans n samples once. Across k rounds there are at most d candidates and up to k selected partners, so the total work is O(k * d * n). Only the current relevance, redundancy, and score vectors of length d are retained, giving O(d) space.",
        uses: [
            "Preprocessing gene expression panels with thousands of correlated probes",
            "Building compact text classifiers from bag-of-words features",
            "Choosing sensor channels that are individually informative but not redundant",
        ],
        references: [
            "H. Peng, F. Long, and C. Ding, Feature Selection Based on Mutual Information, IEEE TPAMI, 2005",
            "T. M. Cover and J. A. Thomas, Elements of Information Theory, 2006",
        ],
        workedExample:
            "With three features where f0 and f1 are nearly identical and both predict the label, while f2 predicts the label weakly but independently, the first round picks whichever of f0 or f1 has the higher relevance. The second round penalizes the twin heavily, so f2 can win despite lower relevance. The third round then picks the remaining twin.",
    },
    id: "mrmr-feature-selection",
    name: "mRMR Feature Selection",
    category: "ml-ai",
    complexity: { time: "O(k * d * n)", space: "O(d)" },
    defaultInput: {
        data: [
            [0, 0, 1, 2],
            [0, 1, 1, 2],
            [0, 0, 2, 2],
            [0, 1, 2, 2],
            [1, 0, 1, 1],
            [1, 1, 1, 0],
            [1, 0, 2, 1],
            [1, 1, 2, 0],
            [2, 0, 1, 0],
            [2, 1, 1, 1],
            [2, 0, 2, 0],
            [2, 1, 2, 1],
        ],
        labels: [0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1],
        k: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "compute relevance I(feature; label) for every feature",
        "initialize the selected set S as empty",
        "repeat until k features have been selected",
        "for each unselected feature compute redundancy (1/|S|) sum I(feature; s)",
        "score each candidate as relevance minus redundancy and pick the maximum",
        "add the winner to S and record its score",
        "done: report the selected features in order",
    ],
};

export default module;
