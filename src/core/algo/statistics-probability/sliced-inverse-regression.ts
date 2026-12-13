/**
 * sliced-inverse-regression.ts - Sliced Inverse Regression
 *
 * Sliced inverse regression finds low-dimensional directions that explain how
 * a response depends on many predictors. It standardizes the predictors, cuts
 * the response into slices, and looks at the covariance of the slice means.
 * Because the slice mean of the predictors is a function of the response, the
 * leading eigenvectors of that covariance point along the useful directions.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SliceNode {
    slice: number;
    x: number;
    y: number;
    state: EntityState;
}

/** Map a standardized coordinate to a positive canvas position. */
function screen(value: number, center: number): number {
    return center + 100 * value;
}

/** Build the scatter, the overall mean, the slice means, and the direction. */
function makeEntities(
    samples: number[][],
    sliceOf: number[],
    mean: number[],
    slices: SliceNode[],
    direction: number[] | null,
    currentSlice: number,
    done: boolean,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = samples.map((point, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "visited";
        } else if (sliceOf[index] === currentSlice) {
            state = "comparing";
        }
        return {
            id: `sample-${index}`,
            type: "node",
            label: `${index}`,
            value: [point[0] ?? 0, point[1] ?? 0],
            state,
            x: screen(point[0] ?? 0, 320),
            y: screen(point[1] ?? 0, 260),
            width: 0,
            height: 0,
            metadata: { role: "sample", index, slice: sliceOf[index] ?? 0, z0: point[0] ?? 0, z1: point[1] ?? 0 },
        };
    });
    entities.push({
        id: "mean",
        type: "node",
        label: "mean",
        value: [mean[0] ?? 0, mean[1] ?? 0],
        state: "pivot",
        x: screen(mean[0] ?? 0, 320),
        y: screen(mean[1] ?? 0, 260),
        width: 0,
        height: 0,
        metadata: { role: "mean", m0: mean[0] ?? 0, m1: mean[1] ?? 0 },
    });
    for (const slice of slices) {
        entities.push({
            id: `slice-${slice.slice}`,
            type: "node",
            label: `s${slice.slice}`,
            value: [slice.x, slice.y],
            state: slice.state,
            x: screen(slice.x, 320),
            y: screen(slice.y, 260),
            width: 0,
            height: 0,
            metadata: { role: "slice", slice: slice.slice, m0: slice.x, m1: slice.y },
        });
    }
    const edges: VisualEdge[] = [];
    if (direction) {
        entities.push({
            id: "tip",
            type: "node",
            label: "v1",
            value: [mean[0] + (direction[0] ?? 0), mean[1] + (direction[1] ?? 0)],
            state: done ? "sorted" : "active",
            x: screen((mean[0] ?? 0) + (direction[0] ?? 0), 320),
            y: screen((mean[1] ?? 0) + (direction[1] ?? 0), 260),
            width: 0,
            height: 0,
            metadata: { role: "direction", d0: direction[0] ?? 0, d1: direction[1] ?? 0 },
        });
        edges.push({
            id: "direction-edge",
            sourceId: "mean",
            targetId: "tip",
            label: "v1",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** Eigen-decomposition of a symmetric two-by-two matrix. */
function eigen2(a: number, b: number, c: number): { values: [number, number]; vector: [number, number] } {
    const trace = a + c;
    const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const l1 = trace / 2 + disc;
    const l2 = trace / 2 - disc;
    let v: [number, number];
    if (Math.abs(b) > 1e-12) {
        v = [b, l1 - a];
    } else {
        v = a >= c ? [1, 0] : [0, 1];
    }
    const norm = Math.hypot(v[0], v[1]) || 1;
    v = [v[0] / norm, v[1] / norm];
    if (v[0] < 0 || (Math.abs(v[0]) < 1e-12 && v[1] < 0)) {
        v = [-v[0], -v[1]];
    }
    return { values: [l1, l2], vector: v };
}

/** The sliced inverse regression generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[][]; y?: number[]; slices?: number } | null) ?? {};
    const rawX: number[][] =
        Array.isArray(task.x) && task.x.length > 0
            ? task.x.map((row) => [Number(row[0] ?? 0), Number(row[1] ?? 0)])
            : [
                  [0, 0], [1, 0.5], [2, 1], [3, 1.5], [4, 2], [5, 2.5],
                  [1, 3], [2, 3.5], [3, 4], [4, 4.5], [5, 5], [6, 5.5],
              ];
    const y: number[] =
        Array.isArray(task.y) && task.y.length === rawX.length
            ? task.y
            : [0.1, 0.4, 1.0, 1.6, 2.1, 2.5, 2.6, 3.2, 3.9, 4.6, 5.0, 5.4];
    const n = rawX.length;
    const slices = Math.max(2, Math.min(n, Math.floor(task.slices ?? 4)));

    const means = [0, 1].map((c) => rawX.reduce((sum, row) => sum + (row[c] ?? 0), 0) / n);
    const sds = [0, 1].map((c) => {
        const m = means[c] ?? 0;
        const v = rawX.reduce((sum, row) => sum + ((row[c] ?? 0) - m) ** 2, 0) / n;
        return Math.sqrt(v) || 1;
    });
    const z: number[][] = rawX.map((row) => [
        ((row[0] ?? 0) - (means[0] ?? 0)) / (sds[0] ?? 1),
        ((row[1] ?? 0) - (means[1] ?? 0)) / (sds[1] ?? 1),
    ]);

    const order = y.map((_, index) => index).sort((a, b) => ((y[a] ?? 0) - (y[b] ?? 0)) || a - b);
    const sliceOf = new Array<number>(n).fill(0);
    for (let h = 0; h < slices; h += 1) {
        const from = Math.floor((h * n) / slices);
        const to = Math.floor(((h + 1) * n) / slices);
        for (let i = from; i < to; i += 1) {
            sliceOf[order[i] ?? 0] = h;
        }
    }

    const overall: number[] = [0, 1].map((c) => z.reduce((sum, row) => sum + (row[c] ?? 0), 0) / n);
    const sliceMeans: number[][] = [];
    const centered: number[][] = [];
    const gamma: number[][] = [
        [0, 0],
        [0, 0],
    ];
    const sliceNodes: SliceNode[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: rawX.map((row, index) => ({
            id: `sample-${index}`,
            type: "node",
            label: `${index}`,
            value: [row[0] ?? 0, row[1] ?? 0],
            state: "idle",
            x: 320 + 60 * (row[0] ?? 0),
            y: 260 + 60 * (row[1] ?? 0),
            width: 0,
            height: 0,
            metadata: { role: "sample", index, slice: 0, z0: row[0] ?? 0, z1: row[1] ?? 0 },
        })),
        edges: [],
        description: `Read ${n} samples with two predictors and a response.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, slices, currentSlice: -1, mean0: means[0] ?? 0, mean1: means[1] ?? 0, sd0: sds[0] ?? 1, sd1: sds[1] ?? 1 },
    };
    step += 1;

    const standardView = makeEntities(z, sliceOf, overall, sliceNodes, null, -1, false);
    yield {
        stepNumber: step,
        entities: standardView.entities,
        edges: standardView.edges,
        description: `Standardized both predictors to zero mean and unit variance.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { n, slices, currentSlice: -1, overallMean: [...overall], mean0: means[0] ?? 0, mean1: means[1] ?? 0 },
    };
    step += 1;

    for (let h = 0; h < slices; h += 1) {
        const members = order.filter((index) => sliceOf[index] === h);
        const m: number[] = [0, 1].map(
            (c) => members.reduce((sum, index) => sum + (z[index]?.[c] ?? 0), 0) / Math.max(1, members.length),
        );
        sliceMeans.push(m);
        sliceNodes.push({ slice: h, x: m[0] ?? 0, y: m[1] ?? 0, state: "active" });
        const meanView = makeEntities(z, sliceOf, overall, sliceNodes, null, h, false);
        yield {
            stepNumber: step,
            entities: meanView.entities,
            edges: meanView.edges,
            description: `Slice ${h} has ${members.length} samples with predictor mean (${(m[0] ?? 0).toFixed(3)}, ${(m[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { n, slices, currentSlice: h, overallMean: [...overall], sliceMean0: m[0] ?? 0, sliceMean1: m[1] ?? 0, sliceMeans: sliceMeans.map((row) => [...row]) },
        };
        step += 1;

        const c: number[] = [(m[0] ?? 0) - (overall[0] ?? 0), (m[1] ?? 0) - (overall[1] ?? 0)];
        centered.push(c);
        const node = sliceNodes[sliceNodes.length - 1];
        if (node) {
            node.x = c[0] ?? 0;
            node.y = c[1] ?? 0;
            node.state = "visited";
        }
        const centerView = makeEntities(z, sliceOf, overall, sliceNodes, null, h, false);
        yield {
            stepNumber: step,
            entities: centerView.entities,
            edges: centerView.edges,
            description: `Centered slice ${h} by the overall mean to get (${(c[0] ?? 0).toFixed(3)}, ${(c[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { n, slices, currentSlice: h, overallMean: [...overall], sliceMean0: m[0] ?? 0, sliceMean1: m[1] ?? 0, centered0: c[0] ?? 0, centered1: c[1] ?? 0, sliceMeans: sliceMeans.map((row) => [...row]), centered: centered.map((row) => [...row]) },
        };
        step += 1;
    }

    for (let h = 0; h < centered.length; h += 1) {
        const weight = order.filter((index) => sliceOf[index] === h).length / n;
        const c = centered[h] ?? [0, 0];
        (gamma[0] as number[])[0] = (gamma[0]?.[0] ?? 0) + weight * (c[0] ?? 0) * (c[0] ?? 0);
        (gamma[0] as number[])[1] = (gamma[0]?.[1] ?? 0) + weight * (c[0] ?? 0) * (c[1] ?? 0);
        (gamma[1] as number[])[0] = (gamma[1]?.[0] ?? 0) + weight * (c[1] ?? 0) * (c[0] ?? 0);
        (gamma[1] as number[])[1] = (gamma[1]?.[1] ?? 0) + weight * (c[1] ?? 0) * (c[1] ?? 0);
    }
    const gammaView = makeEntities(z, sliceOf, overall, sliceNodes, null, -1, false);
    yield {
        stepNumber: step,
        entities: gammaView.entities,
        edges: gammaView.edges,
        description: `Accumulated the weighted covariance of the centered slice means: [${gamma[0]?.[0]?.toFixed(3)}, ${gamma[0]?.[1]?.toFixed(3)}; ${gamma[1]?.[0]?.toFixed(3)}, ${gamma[1]?.[1]?.toFixed(3)}].`,
        codeLineNumber: 4,
        layout: "point",
        meta: { n, slices, currentSlice: -1, overallMean: [...overall], gamma: gamma.map((row) => [...row]) },
    };
    step += 1;

    const eigen = eigen2(gamma[0]?.[0] ?? 0, gamma[0]?.[1] ?? 0, gamma[1]?.[1] ?? 0);
    const directionView = makeEntities(z, sliceOf, overall, sliceNodes, eigen.vector, -1, false);
    yield {
        stepNumber: step,
        entities: directionView.entities,
        edges: directionView.edges,
        description: `Leading SIR direction (${eigen.vector[0].toFixed(3)}, ${eigen.vector[1].toFixed(3)}) with eigenvalue ${eigen.values[0].toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { n, slices, currentSlice: -1, overallMean: [...overall], gamma: gamma.map((row) => [...row]), eigenvalues: [eigen.values[0], eigen.values[1]], direction: [eigen.vector[0], eigen.vector[1]] },
    };
    step += 1;

    const finalView = makeEntities(z, sliceOf, overall, sliceNodes, eigen.vector, -1, true);
    yield {
        stepNumber: step,
        entities: finalView.entities,
        edges: finalView.edges,
        description: `Done: the leading direction explains eigenvalue ${eigen.values[0].toFixed(4)} of the slice-mean covariance.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { n, slices, currentSlice: -1, overallMean: [...overall], gamma: gamma.map((row) => [...row]), eigenvalues: [eigen.values[0], eigen.values[1]], direction: [eigen.vector[0], eigen.vector[1]] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Regressing a response on many predictors can be hard, but regressing each predictor on the response is easy. Sliced inverse regression sorts the samples by the response, averages the predictors inside each slice, and asks which directions of that average vary the most. Those directions are the ones in which the response changes the conditional distribution of the predictors.",
        invariants: [
            "The standardized predictors have mean zero and unit variance before slicing.",
            "Every slice mean is weighted by its slice's share of the sample when the covariance is accumulated.",
            "The accumulated matrix is symmetric and positive semidefinite, so its eigenvalues are real and nonnegative.",
        ],
        correctness:
            "For a model whose conditional mean of the predictors given the response lies in a low-dimensional subspace, the centered slice means lie in that subspace. Their covariance therefore has the same span as the effective dimension reduction space, and the leading eigenvectors of this covariance estimate recover it up to rotation. Slicing approximates the conditional expectation, and standardizing makes the result invariant to the predictors' units.",
        complexityRationale:
            "Standardizing scans n samples with p predictors in O(n p). Slicing sorts the response in O(n log n), slice means cost O(n p), and the covariance costs O(H p^2) for H slices. The eigen-decomposition of a p by p matrix costs O(p^3), so the total is O(n p + n log n + H p^2 + p^3) with O(n + H + p^2) space.",
        uses: [
            "Sufficient dimension reduction before regression or classification",
            "Exploratory analysis of high-dimensional biological data",
            "Building low-dimensional indices for economic and social data",
        ],
        references: [
            "Li, Sliced Inverse Regression for Dimension Reduction, 1991",
            "Cook, Regression Graphics: Ideas for Studying Regressions through Graphics, 1998",
        ],
        workedExample:
            "With two predictors that both rise with the response, each slice mean sits along the diagonal and the centered slice means fan out from the origin. The covariance matrix is nearly a multiple of [[1, 1], [1, 1]], whose leading eigenvector is (1, 1) over the square root of 2.",
    },
    id: "sliced-inverse-regression",
    name: "Sliced Inverse Regression",
    category: "statistics-probability",
    complexity: { time: "O(n p + n log n + H p^2 + p^3)", space: "O(n + H + p^2)" },
    defaultInput: {
        x: [
            [0, 0], [1, 0.5], [2, 1], [3, 1.5], [4, 2], [5, 2.5],
            [1, 3], [2, 3.5], [3, 4], [4, 4.5], [5, 5], [6, 5.5],
        ],
        y: [0.1, 0.4, 1.0, 1.6, 2.1, 2.5, 2.6, 3.2, 3.9, 4.6, 5.0, 5.4],
        slices: 4,
    },
    visualType: "point",
    run,
    pseudocode: [
        "standardize each feature of the predictor matrix",
        "sort the samples by the response and cut them into equal slices",
        "compute the mean predictor vector inside each slice",
        "center each slice mean by the overall mean",
        "accumulate the weighted covariance of the centered slice means",
        "take the leading eigenvectors of that matrix as the SIR directions",
        "done: report the leading direction",
    ],
};

export default module;
