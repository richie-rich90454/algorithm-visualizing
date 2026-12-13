/**
 * slope-one-recommender.ts - Slope One Recommender
 *
 * Slope One is an item-based collaborative filter. For every pair of items it
 * records the average rating difference over the users who rated both, then
 * predicts a missing rating by adding those deviations to the user's known
 * ratings and averaging them with the co-rating counts as weights. It needs no
 * iterative training, only one pass over the rating matrix.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the rating grid, showing predictions as they are filled in. */
function makeCells(
    values: number[][],
    predicted: boolean[][],
    missing: boolean[][],
    rows: number,
    cols: number,
    pair: [number, number],
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const value = values[r]?.[c] ?? 0;
            const isMissing = missing[r]?.[c] ?? false;
            const isPredicted = predicted[r]?.[c] ?? false;
            let state: EntityState = "idle";
            if (done) {
                state = isPredicted ? "sorted" : "visited";
            } else if (isPredicted) {
                state = "highlight";
            } else if (c === pair[0] || c === pair[1]) {
                state = "comparing";
            } else if (isMissing) {
                state = "unvisited";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: isMissing && !isPredicted ? "?" : value.toFixed(2),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, missing: isMissing, predicted: isPredicted, rating: isMissing ? -1 : value },
            });
        }
    }
    return entities;
}

/** The Slope One generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ratings?: Array<Array<number | null>> } | null) ?? {};
    const source: Array<Array<number | null>> = Array.isArray(task.ratings) && task.ratings.length > 0
        ? task.ratings
        : [
              [5, 3, null, 1],
              [4, null, 4, 2],
              [null, 2, 3, 5],
              [3, 4, null, 4],
          ];
    const rows = source.length;
    const cols = Math.max(...source.map((row) => row.length));
    const values: number[][] = [];
    const missing: boolean[][] = [];
    const predicted: boolean[][] = [];
    for (let r = 0; r < rows; r += 1) {
        values.push([]);
        missing.push([]);
        predicted.push([]);
        for (let c = 0; c < cols; c += 1) {
            const raw = source[r]?.[c];
            const isMissing = raw === null || raw === undefined || !Number.isFinite(Number(raw));
            (values[r] as number[]).push(isMissing ? 0 : Number(raw));
            (missing[r] as boolean[]).push(isMissing);
            (predicted[r] as boolean[]).push(false);
        }
    }
    const rated = values.map((row, r) => row.map((value, c) => !(missing[r]?.[c] ?? true) && Number.isFinite(value)));
    const counts: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));
    const deviations: number[][] = Array.from({ length: cols }, () => new Array<number>(cols).fill(0));

    let step = 0;
    const snapshot = (pair: [number, number], done: boolean): VisualEntity[] =>
        makeCells(values, predicted, missing, rows, cols, pair, done);
    yield {
        stepNumber: step,
        entities: snapshot([-1, -1], false),
        edges: [],
        description: `Read a ${rows} by ${cols} rating matrix; entries shown as ? are missing.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { rows, cols, missingCount: missing.flat().filter(Boolean).length, filled: 0 },
    };
    step += 1;

    for (let i = 0; i < cols; i += 1) {
        for (let j = i + 1; j < cols; j += 1) {
            let total = 0;
            let count = 0;
            for (let u = 0; u < rows; u += 1) {
                if (rated[u]?.[i] && rated[u]?.[j]) {
                    total += (values[u]?.[i] ?? 0) - (values[u]?.[j] ?? 0);
                    count += 1;
                }
            }
            if (count === 0) {
                continue;
            }
            yield {
                stepNumber: step,
                entities: snapshot([i, j], false),
                edges: [],
                description: `Items ${i} and ${j}: accumulated difference ${total.toFixed(2)} over ${count} co-rating(s).`,
                codeLineNumber: 1,
                layout: "matrix",
                meta: { rows, cols, pairI: i, pairJ: j, total, count, deviation: 0, filled: predicted.flat().filter(Boolean).length },
            };
            step += 1;

            (counts[i] as number[])[j] = count;
            (counts[j] as number[])[i] = count;
            (deviations[i] as number[])[j] = total / count;
            (deviations[j] as number[])[i] = -total / count;
            yield {
                stepNumber: step,
                entities: snapshot([i, j], false),
                edges: [],
                description: `Deviation for items ${i} and ${j} is ${(total / count).toFixed(3)}.`,
                codeLineNumber: 2,
                layout: "matrix",
                meta: { rows, cols, pairI: i, pairJ: j, total, count, deviation: total / count, filled: predicted.flat().filter(Boolean).length },
            };
            step += 1;
        }
    }

    for (let u = 0; u < rows; u += 1) {
        for (let j = 0; j < cols; j += 1) {
            if (!(missing[u]?.[j] ?? false)) {
                continue;
            }
            let weighted = 0;
            let weight = 0;
            for (let i = 0; i < cols; i += 1) {
                const c = counts[i]?.[j] ?? 0;
                if (i !== j && c > 0 && rated[u]?.[i]) {
                    weighted += ((values[u]?.[i] ?? 0) - (deviations[i]?.[j] ?? 0)) * c;
                    weight += c;
                }
            }
            const prediction =
                weight > 0
                    ? weighted / weight
                    : (() => {
                          const observed = values.map((row, r) => (rated[r]?.[j] ? row[j] ?? 0 : Number.NaN)).filter((v) => Number.isFinite(v));
                          return observed.length > 0 ? observed.reduce((a, b) => a + b, 0) / observed.length : 0;
                      })();
            (values[u] as number[])[j] = prediction;
            (predicted[u] as boolean[])[j] = true;
            yield {
                stepNumber: step,
                entities: snapshot([-1, -1], false),
                edges: [],
                description: `Predicted rating ${prediction.toFixed(3)} for user ${u} on item ${j} from ${weight.toFixed(0)} weighted co-rating(s).`,
                codeLineNumber: 3,
                layout: "matrix",
                meta: { rows, cols, user: u, item: j, prediction, weight, filled: predicted.flat().filter(Boolean).length },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: snapshot([-1, -1], true),
        edges: [],
        description: `Filled ${predicted.flat().filter(Boolean).length} missing ratings with Slope One predictions.`,
        codeLineNumber: 4,
        layout: "matrix",
        meta: {
            rows,
            cols,
            filled: predicted.flat().filter(Boolean).length,
            predictions: values.map((row) => row.map((v) => Number(v.toFixed(6)))),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If people who liked item A usually liked item B one point more, then a user's rating of A tells you roughly what they would give B. Slope One collects those average differences for every item pair and adds them to whatever the user has already rated, weighting each opinion by how many people supported it.",
        invariants: [
            "A deviation between two items exists only if at least one user rated both.",
            "The deviation from i to j is the negation of the deviation from j to i.",
            "A prediction is a weighted average of one-term estimates, with weights equal to co-rating counts.",
        ],
        correctness:
            "For a user who rated item i, the one-term estimate of item j is r_i minus the average of r_i minus r_j, which is unbiased when the differences are stationary across users. Averaging several such estimates with inverse-variance-like weights given by their support counts reduces the variance. When no item pair has support, the fallback uses the observed item mean, so a prediction is always produced.",
        complexityRationale:
            "Building deviations scans every user for every item pair, which is O(users * items^2). Predicting every missing entry costs O(users * items^2) in the worst case, and the tables use O(items^2) space.",
        uses: [
            "Fast baseline recommender systems",
            "Rating prediction in online stores and streaming catalogs",
            "Cold-start-friendly item-item collaborative filtering",
        ],
        references: [
            "Lemire and Maclachlan, Slope One Predictors for Online Rating-Based Collaborative Filtering, 2005",
            "Koren, Bell, and Volinsky, Matrix Factorization Techniques for Recommender Systems, 2009",
        ],
        workedExample:
            "Users rate items 0 and 1 as (5,3) and (3,4), giving differences 2 and -1 with average 0.5. A user who rated item 0 with 5 gets the estimate 5 - 0.5 = 4.5 for item 1, weighted by the two supporting users.",
    },
    id: "slope-one-recommender",
    name: "Slope One Recommender",
    category: "ml-ai",
    complexity: { time: "O(users * items^2)", space: "O(items^2)" },
    defaultInput: {
        ratings: [
            [5, 3, null, 1],
            [4, null, 4, 2],
            [null, 2, 3, 5],
            [3, 4, null, 4],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the user-by-item rating matrix and mark missing entries",
        "for each pair of items, accumulate rating differences over users who rated both",
        "divide each total by its count to get a deviation",
        "for each missing entry, average the deviations of rated items weighted by counts",
        "done: fill in the predicted ratings",
    ],
};

export default module;
