/**
 * alternating-least-squares-matrix-factorization.ts - ALS Matrix Factorization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Collaborative filtering with explicit ratings can be solved by low-rank
 * matrix factorization: a user factor p_u and an item factor q_i predict the
 * rating as their dot product. Because the two blocks of factors appear
 * symmetrically, the problem splits into two ordinary least squares problems.
 * Alternate between them: fix the items and solve every user factor exactly,
 * then fix the users and solve every item factor exactly. A ridge penalty keeps
 * each solve well conditioned, and a seeded initialization makes replay
 * deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (users + items) * rank^3 + ratings * rank^2)
 *   Space: O((users + items) * rank) for the factors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per rating entry in the user-by-item matrix.
 *   - The user row being solved is yellow, the item column is blue.
 *   - Metadata carries the factors and the current root mean squared error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Solve A x = b for a small dense system with partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) {
            continue;
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const diagonal = a[col]![col]!;
        for (let j = col; j <= n; j += 1) {
            a[col]![j] = a[col]![j]! / diagonal;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]![col]!;
            if (factor === 0) {
                continue;
            }
            for (let j = col; j <= n; j += 1) {
                a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

function dot(a: number[], b: number[]): number {
    let total = 0;
    for (let i = 0; i < a.length; i += 1) {
        total += a[i]! * (b[i] ?? 0);
    }
    return total;
}

/** Regularized normal equations for one row of a factor block. */
function ridgeSolve(
    factors: number[][],
    indices: number[],
    targets: number[],
    rank: number,
    lambda: number,
): number[] {
    const a: number[][] = Array.from({ length: rank }, (_, i) =>
        Array.from({ length: rank }, (_, j) => (i === j ? lambda : 0)),
    );
    const b: number[] = new Array(rank).fill(0);
    for (let t = 0; t < indices.length; t += 1) {
        const factor = factors[indices[t]!]!;
        const target = targets[t]!;
        for (let i = 0; i < rank; i += 1) {
            b[i] = b[i]! + target * factor[i]!;
            for (let j = 0; j < rank; j += 1) {
                a[i]![j] = a[i]![j]! + factor[i]! * factor[j]!;
            }
        }
    }
    return solveLinear(a, b);
}

/** Root mean squared error over the observed ratings. */
function rmseOf(
    ratings: number[][],
    users: number[][],
    items: number[][],
    observed: Array<[number, number]>,
): number {
    if (observed.length === 0) {
        return 0;
    }
    let total = 0;
    for (const [u, i] of observed) {
        const error = ratings[u]![i]! - dot(users[u]!, items[i]!);
        total += error * error;
    }
    return Math.sqrt(total / observed.length);
}

/** Build the rating cells with the active row or column highlighted. */
function makeCells(
    ratings: number[][],
    activeRow: number,
    activeColumn: number,
    finished: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let u = 0; u < ratings.length; u += 1) {
        for (let i = 0; i < ratings[u]!.length; i += 1) {
            const rating = ratings[u]![i]!;
            let state: EntityState = "idle";
            if (finished) {
                state = "sorted";
            } else if (u === activeRow) {
                state = "comparing";
            } else if (i === activeColumn) {
                state = "visited";
            }
            entities.push({
                id: `cell-${u}-${i}`,
                type: "cell",
                label: rating > 0 ? rating.toFixed(1) : ".",
                value: rating,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: u, col: i, observed: rating > 0 },
            });
        }
    }
    return entities;
}

/** Alternating least squares on a sparse explicit rating matrix. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            ratings?: number[][];
            rank?: number;
            iterations?: number;
            lambda?: number;
            seed?: number;
        } | null) ?? {};
    const ratings: number[][] = task.ratings ?? [
        [5, 3, 0, 1, 0],
        [4, 0, 0, 1, 2],
        [1, 1, 0, 5, 4],
        [0, 0, 5, 4, 0],
    ];
    const userCount = ratings.length;
    const itemCount = ratings[0]?.length ?? 0;
    const rank = Math.max(
        1,
        Math.min(
            Number.isFinite(task.rank) ? Math.floor(task.rank as number) : 2,
            Math.max(1, Math.min(userCount, itemCount)),
        ),
    );
    const iterations = Math.max(1, Math.min(25, Math.floor(task.iterations ?? 3)));
    const lambda = Math.max(0, task.lambda ?? 0.1);
    const seed = Math.floor(task.seed ?? 5);
    const random = mulberry32(seed);

    const observed: Array<[number, number]> = [];
    for (let u = 0; u < userCount; u += 1) {
        for (let i = 0; i < itemCount; i += 1) {
            if ((ratings[u]![i] ?? 0) > 0) {
                observed.push([u, i]);
            }
        }
    }

    const users: number[][] = Array.from({ length: userCount }, () => new Array(rank).fill(0));
    const items: number[][] = Array.from({ length: itemCount }, () =>
        Array.from({ length: rank }, () => (random() - 0.5) * 0.2),
    );
    let bestRmse = Number.POSITIVE_INFINITY;
    let bestUsers: number[][] = users.map((row) => [...row]);
    let bestItems: number[][] = items.map((row) => [...row]);
    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makeCells(ratings, -1, -1, false),
        edges: [],
        description: `Initialized ${itemCount} item factors of rank ${rank} from seed ${seed}; ${observed.length} ratings are observed.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { users: userCount, items: itemCount, rank, lambda, observed: observed.length },
    };

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(ratings, -1, -1, false),
            edges: [],
            description: `Iteration ${iteration}: alternating between the user and item least squares solves.`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { iteration, rank, lambda },
        };

        for (let u = 0; u < userCount; u += 1) {
            const indices: number[] = [];
            const targets: number[] = [];
            for (let i = 0; i < itemCount; i += 1) {
                const rating = ratings[u]![i] ?? 0;
                if (rating > 0) {
                    indices.push(i);
                    targets.push(rating);
                }
            }
            users[u] = ridgeSolve(items, indices, targets, rank, lambda);
            yield {
                stepNumber: stepNumber++,
                entities: makeCells(ratings, u, -1, false),
                edges: [],
                description: `Solved user ${u}: factor (${users[u]!.map((value) => value.toFixed(3)).join(", ")}).`,
                codeLineNumber: 2,
                layout: "matrix",
                meta: {
                    iteration,
                    user: u,
                    factor: [...users[u]!],
                    ratedItems: indices.length,
                    itemFactors: items.map((row) => [...row]),
                },
            };
        }

        for (let i = 0; i < itemCount; i += 1) {
            const indices: number[] = [];
            const targets: number[] = [];
            for (let u = 0; u < userCount; u += 1) {
                const rating = ratings[u]![i] ?? 0;
                if (rating > 0) {
                    indices.push(u);
                    targets.push(rating);
                }
            }
            items[i] = ridgeSolve(users, indices, targets, rank, lambda);
            yield {
                stepNumber: stepNumber++,
                entities: makeCells(ratings, -1, i, false),
                edges: [],
                description: `Solved item ${i}: factor (${items[i]!.map((value) => value.toFixed(3)).join(", ")}).`,
                codeLineNumber: 3,
                layout: "matrix",
                meta: {
                    iteration,
                    item: i,
                    factor: [...items[i]!],
                    ratedUsers: indices.length,
                    userFactors: users.map((row) => [...row]),
                },
            };
        }

        const rmse = rmseOf(ratings, users, items, observed);
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(ratings, -1, -1, false),
            edges: [],
            description: `Training root mean squared error after iteration ${iteration}: ${rmse.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { iteration, rmse: Number(rmse.toFixed(6)) },
        };

        const improved = rmse < bestRmse;
        if (improved) {
            bestRmse = rmse;
            bestUsers = users.map((row) => [...row]);
            bestItems = items.map((row) => [...row]);
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(ratings, -1, -1, false),
            edges: [],
            description: improved
                ? `New best error ${bestRmse.toFixed(4)}; keeping these factors.`
                : `Error ${rmse.toFixed(4)} did not beat the best ${bestRmse.toFixed(4)}; keeping the earlier factors.`,
            codeLineNumber: 5,
            layout: "matrix",
            meta: { iteration, improved, bestRmse: Number(bestRmse.toFixed(6)) },
        };
    }

    yield {
        stepNumber,
        entities: makeCells(ratings, -1, -1, true),
        edges: [],
        description: `Done: best training error ${bestRmse.toFixed(4)} with rank ${rank} factors.`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: {
            rank,
            lambda,
            iterations,
            bestRmse: Number(bestRmse.toFixed(6)),
            users: bestUsers.map((row) => row.map((value) => Number(value.toFixed(6)))),
            items: bestItems.map((row) => row.map((value) => Number(value.toFixed(6)))),
        },
    };
}

/** The ALS matrix factorization module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine every user and every item as a short list of hidden tastes such as 'likes quiet dramas' or 'is a recent release'. A rating is predicted by matching those lists. If the item lists were known, each user list could be fit by ordinary least squares; if the user lists were known, so could each item list. Alternating between the two exact solves improves the fit without ever forming the full rating matrix.",
        invariants: [
            "Each user solve minimizes the regularized squared error over that user's observed ratings.",
            "Each item solve minimizes the regularized squared error over that item's observed ratings.",
            "The recorded best error never increases across iterations.",
        ],
        correctness:
            "For fixed item factors the objective is a strictly convex quadratic in each user factor because the ridge term makes the normal matrix positive definite, so the linear solve returns its unique minimizer. The same argument holds for each item factor with the users fixed. Each half-step therefore cannot increase the objective, and the sequence of objectives is bounded below by zero, so it converges to a stationary point. The penalty keeps the solution unique and shrinks factors that few ratings constrain.",
        complexityRationale:
            "Each user or item solve builds a rank-by-rank normal matrix in O(rated * rank^2) and factors it in O(rank^3); over all rows and iterations this gives the stated product. Only the two factor blocks of size (users + items) * rank are stored.",
        uses: [
            "Movie, music, and product recommendation with explicit star ratings",
            "Imputing missing entries in a low-rank data matrix",
            "Baseline models for ranking and personalization systems",
        ],
        references: [
            "Koren, Bell, and Volinsky, Matrix Factorization Techniques for Recommender Systems, 2009",
            "Hu, Koren, and Volinsky, Collaborative Filtering for Implicit Feedback Datasets, 2008",
        ],
        workedExample:
            "With two users who both rate an item 5 and 3 and a rank of two, the first item solve fits a factor close to the average response of those users. The user solves then move each user factor toward their own ratings while the ridge penalty pulls rare raters toward zero, and the error drops from its random initial value within two or three alternations.",
    },
    id: "alternating-least-squares-matrix-factorization",
    name: "Alternating Least Squares (Matrix Factorization)",
    category: "ml-ai",
    complexity: {
        time: "O(iterations * (users + items) * rank^3 + ratings * rank^2)",
        space: "O((users + items) * rank)",
    },
    defaultInput: {
        ratings: [
            [5, 3, 0, 1, 0],
            [4, 0, 0, 1, 2],
            [1, 1, 0, 5, 4],
            [0, 0, 5, 4, 0],
        ],
        rank: 2,
        iterations: 3,
        lambda: 0.1,
        seed: 5,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "initialize the item factors from a seeded generator",
        "for each iteration",
        "for each user solve the regularized least squares for p_u",
        "for each item solve the regularized least squares for q_i",
        "compute the training root mean squared error",
        "keep the factor pair with the lowest error so far",
        "done: report the best factors and error",
    ],
};

export default module;
