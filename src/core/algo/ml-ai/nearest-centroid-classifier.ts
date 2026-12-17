/**
 * nearest-centroid-classifier.ts - Nearest Centroid (Rocchio) Classifier
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The nearest centroid classifier summarizes each class by the mean of its
 * training points and labels a query with the class whose mean is closest.
 * Unlike k-nearest-neighbors it stores one prototype per class, so prediction
 * costs a single distance per class regardless of how many points were seen.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n d) to build the centroids plus O(k d) to classify
 *   Space: O(k d) for k class prototypes in d dimensions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Training points are nodes labeled by class.
 *   - Each class mean becomes a pivot node once computed.
 *   - The query is a distinct node, and the final choice is drawn as an edge.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface CentroidInput {
    points?: Point[];
    labels?: number[];
    query?: Point;
}

interface Scene {
    centroids: Array<{ label: number; point: Point }>;
    pointState: Map<number, EntityState>;
    centroidState: Map<number, EntityState>;
    queryState: EntityState;
    edges: VisualEdge[];
}

/** Build all nodes and edges for one frame. */
function scene(
    points: Point[],
    labels: number[],
    query: Point,
    s: Scene,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `train-${index}`,
        type: "node" as const,
        label: String(labels[index] ?? 0),
        value: [x, y],
        state: s.pointState.get(index) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, label: labels[index] ?? 0 },
    }));
    for (const centroid of s.centroids) {
        entities.push({
            id: `centroid-${centroid.label}`,
            type: "node",
            label: `c${centroid.label}`,
            value: [centroid.point[0], centroid.point[1]],
            state: s.centroidState.get(centroid.label) ?? "pivot",
            x: centroid.point[0],
            y: centroid.point[1],
            width: 0,
            height: 0,
            metadata: { centroid: centroid.label },
        });
    }
    entities.push({
        id: "query",
        type: "node",
        label: "?",
        value: [query[0], query[1]],
        state: s.queryState,
        x: query[0],
        y: query[1],
        width: 0,
        height: 0,
        metadata: { query: true },
    });
    return { entities, edges: s.edges };
}

/** The nearest centroid generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CentroidInput | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [0.5, 0.5],
        [1, 0],
        [3, 3],
        [3.5, 3],
        [4, 3.5],
    ];
    const labels: number[] = task.labels ?? [0, 0, 0, 1, 1, 1];
    const query: Point = task.query ?? [1.5, 1.2];
    const classes = Array.from(new Set(labels)).sort((a, b) => a - b);

    let step = 0;
    yield {
        stepNumber: step,
        entities: scene(points, labels, query, {
            centroids: [],
            pointState: new Map(),
            centroidState: new Map(),
            queryState: "pivot",
            edges: [],
        }).entities,
        edges: [],
        description: `Classify query (${query[0]}, ${query[1]}) with the nearest of ${classes.length} class centroids.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { classes: [...classes], centroids: [], distances: [], prediction: -1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: scene(points, labels, query, {
            centroids: [],
            pointState: new Map(),
            centroidState: new Map(),
            queryState: "pivot",
            edges: [],
        }).entities,
        edges: [],
        description: `Group the ${points.length} training points by their class label.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { classes: [...classes], centroids: [], distances: [], prediction: -1 },
    };
    step += 1;

    const centroids: Array<{ label: number; point: Point }> = [];
    for (const label of classes) {
        const members = points.filter((_, index) => labels[index] === label);
        const state = new Map<number, EntityState>();
        points.forEach((_, index) => {
            if (labels[index] === label) state.set(index, "comparing");
        });
        yield {
            stepNumber: step,
            entities: scene(points, labels, query, {
                centroids: [...centroids],
                pointState: state,
                centroidState: new Map(),
                queryState: "pivot",
                edges: [],
            }).entities,
            edges: [],
            description: `Class ${label} has ${members.length} member point(s).`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                classes: [...classes],
                centroids: centroids.map((c) => [...c.point]),
                distances: [],
                prediction: -1,
            },
        };
        step += 1;

        const mean: Point =
            members.length === 0
                ? [0, 0]
                : [
                      members.reduce((sum, p) => sum + p[0], 0) / members.length,
                      members.reduce((sum, p) => sum + p[1], 0) / members.length,
                  ];
        centroids.push({ label, point: mean });
        yield {
            stepNumber: step,
            entities: scene(points, labels, query, {
                centroids: [...centroids],
                pointState: new Map(),
                centroidState: new Map([[label, "pivot"]]),
                queryState: "pivot",
                edges: [],
            }).entities,
            edges: [],
            description: `The centroid of class ${label} is (${mean[0].toFixed(3)}, ${mean[1].toFixed(3)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                classes: [...classes],
                centroids: centroids.map((c) => [...c.point]),
                distances: [],
                prediction: -1,
            },
        };
        step += 1;
    }

    const distances: number[] = [];
    const edges: VisualEdge[] = [];
    for (const centroid of centroids) {
        const distance = Math.hypot(centroid.point[0] - query[0], centroid.point[1] - query[1]);
        distances.push(distance);
        edges.push({
            id: `edge-query-${centroid.label}`,
            sourceId: "query",
            targetId: `centroid-${centroid.label}`,
            label: distance.toFixed(3),
            state: "path",
            directed: false,
        });
        yield {
            stepNumber: step,
            entities: scene(points, labels, query, {
                centroids: [...centroids],
                pointState: new Map(),
                centroidState: new Map([[centroid.label, "comparing"]]),
                queryState: "pivot",
                edges: [...edges],
            }).entities,
            edges: [...edges],
            description: `The query is ${distance.toFixed(3)} away from the class ${centroid.label} centroid.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                classes: [...classes],
                centroids: centroids.map((c) => [...c.point]),
                distances: [...distances],
                prediction: -1,
            },
        };
        step += 1;
    }

    let best = 0;
    for (let i = 1; i < distances.length; i += 1) {
        if ((distances[i] ?? Infinity) < (distances[best] ?? Infinity)) best = i;
    }
    const winner = centroids[best];
    yield {
        stepNumber: step,
        entities: scene(points, labels, query, {
            centroids: [...centroids],
            pointState: new Map(),
            centroidState: new Map([[winner?.label ?? 0, "sorted"]]),
            queryState: "pivot",
            edges: [...edges],
        }).entities,
        edges: [...edges],
        description: `The smallest distance is ${(distances[best] ?? 0).toFixed(3)}, belonging to class ${winner?.label ?? 0}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            classes: [...classes],
            centroids: centroids.map((c) => [...c.point]),
            distances: [...distances],
            prediction: winner?.label ?? -1,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: scene(points, labels, query, {
            centroids: [...centroids],
            pointState: new Map(),
            centroidState: new Map([[winner?.label ?? 0, "sorted"]]),
            queryState: "sorted",
            edges: [...edges],
        }).entities,
        edges: [...edges],
        description: `Done: the query is labeled ${winner?.label ?? -1}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            classes: [...classes],
            centroids: centroids.map((c) => [...c.point]),
            distances: [...distances],
            prediction: winner?.label ?? -1,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of remembering every training point, summarize each class by its average position. A new point then goes to whichever average is closest. The rule is fast and smooth, and it works best when classes form compact blobs of similar size, because a single mean cannot describe a class with several separated modes.",
        invariants: [
            "Each centroid is the arithmetic mean of the points carrying its label.",
            "The prediction is the label of the centroid with the smallest Euclidean distance to the query.",
            "Adding a point to a class moves that class centroid toward the point.",
        ],
        correctness:
            "For a query, the classifier evaluates the squared distance to every class mean and returns the minimizer. Since the means partition the training data by label, the returned label is always one of the observed classes, and the choice is exactly the minimum over the finite set of prototypes. Under a shared-covariance Gaussian model with equal priors, the class mean is the sufficient statistic, so the rule is the maximum likelihood decision.",
        complexityRationale:
            "Computing each centroid touches every point of that class once, so all centroids cost O(n d). Classifying needs one distance per class, O(k d), and storing the prototypes costs O(k d) space.",
        uses: [
            "Fast text classification with tf-idf vectors, the classic Rocchio method",
            "Baseline image or sensor classification before trying heavier models",
            "Prototype compression of large labeled datasets",
        ],
        references: [
            "Rocchio, Relevance Feedback in Information Retrieval, 1971",
            "Manning, Raghavan, and Schutze, Introduction to Information Retrieval, Chapter 14",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, nearest prototypes",
        ],
        workedExample:
            "Class 0 has points (0,0), (0.5,0.5), (1,0) with mean about (0.5, 0.17); class 1 has (3,3), (3.5,3), (4,3.5) with mean about (3.5, 3.17). The query (1.5, 1.2) is roughly 1.34 from the first mean and 2.75 from the second, so it is labeled 0.",
    },
    id: "nearest-centroid-classifier",
    name: "Nearest Centroid Classifier",
    category: "ml-ai",
    complexity: { time: "O(n d + k d)", space: "O(k d)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.5, 0.5],
            [1, 0],
            [3, 3],
            [3.5, 3],
            [4, 3.5],
        ],
        labels: [0, 0, 0, 1, 1, 1],
        query: [1.5, 1.2],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the labeled points and the query",
        "group the points by class",
        "compute the mean of each class",
        "measure the query distance to each class mean",
        "select the class with the smallest distance",
        "done: label the query with that class",
    ],
};

export default module;
