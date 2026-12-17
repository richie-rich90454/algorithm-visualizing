/**
 * pagel-lambda-phylogenetic-signal.ts – Pagel's Lambda
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pagel's lambda measures how strongly a trait follows the phylogeny. It
 * rescales the off-diagonal entries of the phylogenetic covariance matrix by a
 * factor lambda between 0 and 1 while leaving the diagonal (the tip variances)
 * untouched:
 *
 *     C_lambda[i][j] = lambda * C[i][j]   for i != j
 *     C_lambda[i][i] = C[i][i]
 *
 * A lambda of 0 removes all shared history and is equivalent to a star tree; a
 * lambda of 1 keeps the tree unchanged. For each lambda the trait is fitted by
 * generalized least squares and the Gaussian log-likelihood is recorded. The
 * estimate is the lambda with the highest likelihood, found here by a grid
 * search.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g n³) – g grid values, each with two n by n solves
 *   Space: O(n²) for the covariance matrix and its working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current lambda is shown on the root node as YELLOW (comparing).
 *   - Tips with a trait value are BLUE (active).
 *   - The best lambda so far is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Lambda is bounded to [0, 1]; values near 1 indicate strong signal.
 *   - The diagonal of the covariance is the root-to-tip distance.
 *   - Scaling all branch lengths by a constant does not change the estimate.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LambdaInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
    trait?: Record<string, number>;
}

function solve(matrix: number[][], rhs: number[]): { x: number[]; logDet: number } {
    const n = rhs.length;
    const m = matrix.map((row, i) => [...row, rhs[i] as number]);
    let logDet = 0;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const pivotValue = m[pivot]?.[col] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            return { x: new Array<number>(n).fill(0), logDet: Number.NEGATIVE_INFINITY };
        }
        if (pivot !== col) {
            const tmp = m[pivot] as number[];
            m[pivot] = m[col] as number[];
            m[col] = tmp;
        }
        const pv = m[col]?.[col] ?? 1;
        logDet += Math.log(Math.abs(pv));
        for (let row = col + 1; row < n; row += 1) {
            const factor = (m[row]?.[col] ?? 0) / pv;
            if (factor === 0) {
                continue;
            }
            for (let c = col; c <= n; c += 1) {
                (m[row] as number[])[c] =
                    ((m[row] as number[])[c] ?? 0) - factor * ((m[col] as number[])[c] ?? 0);
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i -= 1) {
        let sum = m[i]?.[n] ?? 0;
        for (let j = i + 1; j < n; j += 1) {
            sum -= ((m[i] as number[])[j] ?? 0) * (x[j] as number);
        }
        x[i] = sum / ((m[i] as number[])[i] as number);
    }
    return { x, logDet };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LambdaInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "C",
            },
        ),
    );
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F", "G"])];
    const branchLengths = task.branchLengths ?? { B: 1, C: 1, D: 2, E: 2, F: 2, G: 2 };
    const trait = task.trait ?? { D: 1.0, E: 1.2, F: 5.0, G: 5.2 };

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids).map((edge) => {
        const child = edge.targetId.replace("node-", "");
        return { ...edge, label: String(branchLengths[child] ?? 1) };
    });

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const depth = new Map<string, number>();
    const rootDist = new Map<string, number>();
    if (root) {
        depth.set(root, 0);
        rootDist.set(root, 0);
        const queue: string[] = [root];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            for (const child of children.get(u) ?? []) {
                if (depth.has(child)) continue; // guard: a cyclic parent map would loop forever
                depth.set(child, (depth.get(u) ?? 0) + 1);
                rootDist.set(child, (rootDist.get(u) ?? 0) + (branchLengths[child] ?? 1));
                queue.push(child);
            }
        }
    }
    const lca = (u: string, v: string): string => {
        let a = u;
        let b = v;
        for (let guard = 2 * ids.length + 2; guard > 0 && a !== b; guard -= 1) {
            const da = depth.get(a) ?? 0;
            const db = depth.get(b) ?? 0;
            if (da > db) a = parentMap.get(a) ?? a;
            else if (db > da) b = parentMap.get(b) ?? b;
            else {
                a = parentMap.get(a) ?? a;
                b = parentMap.get(b) ?? b;
            }
        }
        return a;
    };

    const tips = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const n = tips.length;
    const x = tips.map((id) => trait[id] ?? 0);
    const covariance = tips.map((u) => tips.map((v) => rootDist.get(lca(u, v)) ?? 0));

    let step = 0;
    let bestLambda = 0;
    let bestLogLik = Number.NEGATIVE_INFINITY;
    const snap = (
        description: string,
        line: number,
        lambda: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (node.label === root) {
                state = lambda === bestLambda ? "sorted" : "comparing";
            } else if (trait[node.label] !== undefined) {
                state = "active";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    trait: trait[node.label] ?? 0,
                    lambda,
                    best: bestLambda,
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { lambda, bestLambda, bestLogLik, ...extra },
        };
    };

    if (!root) {
        yield snap("Empty tree: lambda is 0.", 0, 0, { lambda: 0 });
        return;
    }

    yield snap("Build the phylogenetic covariance from shared path lengths.", 0, 0, {
        tips: n,
    });
    yield snap(`Trait values: ${tips.map((id, i) => `${id}=${x[i]}`).join(", ")}.`, 1, 0, {
        tips: n,
    });

    if (n < 2) {
        yield snap("Fewer than two tips: lambda cannot be estimated.", 6, 0, { lambda: 0 });
        return;
    }

    const grid = Array.from({ length: 11 }, (_, i) => i / 10);
    for (const lambda of grid) {
        const scaled = covariance.map((row, i) =>
            row.map((value, j) => (i === j ? value : lambda * value)),
        );
        yield snap(
            `Scale the off-diagonal covariance by lambda = ${lambda.toFixed(1)}.`,
            2,
            lambda,
        );

        const ones = new Array<number>(n).fill(1);
        const z = solve(scaled, ones);
        const y = solve(scaled, x);
        if (!Number.isFinite(z.logDet) || !Number.isFinite(y.logDet)) {
            yield snap("Covariance is singular at this lambda; skip it.", 3, lambda);
            continue;
        }

        const sumZ = z.x.reduce((acc, value) => acc + value, 0);
        const sumY = y.x.reduce((acc, value) => acc + value, 0);
        const mean = sumZ === 0 ? 0 : sumY / sumZ;
        let quad = 0;
        for (let i = 0; i < n; i += 1) {
            const residual = (x[i] as number) - mean;
            quad += residual * ((y.x[i] as number) - mean * (z.x[i] as number));
        }
        const sigma2 = quad / n;
        const logDet = z.logDet;
        yield snap(
            `Generalized least squares at lambda = ${lambda.toFixed(1)}: mean ${mean.toFixed(4)}, variance ${sigma2.toFixed(4)}.`,
            3,
            lambda,
            { mean },
        );

        if (!(sigma2 > 0)) {
            yield snap("Nonpositive variance at this lambda; skip it.", 4, lambda);
            continue;
        }
        const logLik = -0.5 * (n * Math.log(2 * Math.PI) + n * Math.log(sigma2) + logDet);
        yield snap(
            `Log-likelihood at lambda = ${lambda.toFixed(1)} is ${logLik.toFixed(4)}.`,
            4,
            lambda,
            { logLik },
        );

        if (logLik > bestLogLik) {
            bestLogLik = logLik;
            bestLambda = lambda;
            yield snap(
                `New best lambda: ${lambda.toFixed(1)} with log-likelihood ${logLik.toFixed(4)}.`,
                5,
                lambda,
                { logLik },
            );
        }
    }

    yield snap(`The grid search selects lambda = ${bestLambda.toFixed(1)}.`, 6, bestLambda, {
        lambda: bestLambda,
        logLik: bestLogLik,
    });
}

const module: AlgorithmModule = {
    id: "pagel-lambda-phylogenetic-signal",
    name: "Pagel's Lambda",
    category: "tree",
    complexity: { time: "O(g n³)", space: "O(n²)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        branchLengths: { B: 1, C: 1, D: 2, E: 2, F: 2, G: 2 },
        trait: { D: 1.0, E: 1.2, F: 5.0, G: 5.2 },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "build the phylogenetic covariance from shared path lengths",
        "attach a trait value to every tip",
        "scale off-diagonal covariance entries by lambda",
        "fit the trait mean and variance by generalized least squares",
        "evaluate the Gaussian log-likelihood for this lambda",
        "keep lambda if its likelihood is the largest so far",
        "return the lambda estimate from the grid search",
    ],
    education: {
        intuition:
            "Lambda dials how much of the tree's shared history the trait sees. At zero the tips are treated as independent; at one the trait follows the tree exactly. Fitting the trait at each setting and keeping the most likely one tells us how much phylogenetic signal the data carry.",
        invariants: [
            "The diagonal of the covariance stays equal to the root-to-tip distance.",
            "Lambda stays in the closed interval from 0 to 1.",
            "At lambda equal to 1 the working covariance is the original tree covariance.",
        ],
        correctness:
            "For a fixed lambda, the trait is multivariate normal with covariance sigma squared times C_lambda. The generalized least squares formulas for the mean and variance are the maximum likelihood estimates, and the profile log-likelihood follows from the multivariate normal density. Evaluating every grid point and keeping the maximum therefore returns the grid estimate of lambda.",
        complexityRationale:
            "Each lambda needs two solves of an n by n system, which is O(n³) by Gaussian elimination, and the covariance itself is O(n²). With g grid points the total is O(g n³) time and O(n²) space.",
        uses: [
            "Quantifying phylogenetic signal in comparative traits",
            "Deciding whether to use phylogenetic comparative methods",
            "Testing whether a trait evolves as Brownian motion",
            "Correcting regression models for shared ancestry",
        ],
        references: [
            "Pagel, Inferring the Historical Patterns of Biological Evolution, Nature, 1999",
            "Freckleton, Harvey, and Pagel, Phylogenetic Analysis and Comparative Data, 2002",
        ],
        workedExample:
            "Two clades with trait values near 1 and near 5 are strongly separated by the tree, so likelihood is highest when lambda is close to 1. If the same values were shuffled across the tips, lambda near 0 would fit best.",
    },
};

export default module;
