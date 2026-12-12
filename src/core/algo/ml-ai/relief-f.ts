/**
 * relief-f.ts - ReliefF Feature Weighting
 *
 * ReliefF estimates how useful each feature is for classification. For every
 * labeled instance it finds the nearest neighbors of the same class (hits) and
 * of every other class (misses). A feature earns weight when it separates an
 * instance from its misses and loses weight when it fails to separate it from
 * its hits. Misses are weighted by the prior of their class so that rare
 * classes are not drowned out by common ones.
 *
 * Time:  O(instances^2 * features + instances * features * neighbors)
 * Space: O(instances * features)
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ReliefInput {
    points?: number[][];
    labels?: number[];
    k?: number;
}

function makeNodes(
    points: number[][],
    labels: number[],
    current: number,
    hits: number[],
    misses: number[],
    done: boolean,
): VisualEntity[] {
    return points.map((point, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === current) {
            state = "comparing";
        } else if (hits.includes(index)) {
            state = "visited";
        } else if (misses.includes(index)) {
            state = "swapped";
        }
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: `p${index}:${labels[index] ?? 0}`,
            value: point.slice(),
            state,
            x: point[0] ?? 0,
            y: point[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { index, label: labels[index] ?? 0, features: point.length },
        };
    });
}

function makeEdges(current: number, hits: number[], misses: number[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const hit of hits) {
        edges.push({
            id: `hit-${current}-${hit}`,
            sourceId: `point-${current}`,
            targetId: `point-${hit}`,
            label: "hit",
            state: "path",
            directed: true,
        });
    }
    for (const miss of misses) {
        edges.push({
            id: `miss-${current}-${miss}`,
            sourceId: `point-${current}`,
            targetId: `point-${miss}`,
            label: "miss",
            state: "error",
            directed: true,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ReliefInput | null) ?? {};
    const points: number[][] = Array.isArray(task.points) && task.points.length >= 2
        ? task.points.map((point) => (Array.isArray(point) ? point.map(Number) : [Number(point)]))
        : [
              [0.1, 0.5, 0.2],
              [0.2, 0.1, 0.4],
              [0.15, 0.8, 0.1],
              [0.05, 0.3, 0.6],
              [0.9, 0.4, 0.3],
              [0.8, 0.9, 0.5],
              [0.85, 0.2, 0.2],
              [0.95, 0.6, 0.4],
          ];
    const n = points.length;
    const labels: number[] = Array.isArray(task.labels) && task.labels.length >= n
        ? task.labels.slice(0, n).map(Number)
        : [0, 0, 0, 0, 1, 1, 1, 1];
    const features = Math.max(1, ...points.map((point) => point.length));
    const k = Math.min(n - 1, Math.max(1, Math.floor(Number(task.k ?? 2)) || 2));

    const ranges: number[] = [];
    for (let f = 0; f < features; f += 1) {
        let low = Infinity;
        let high = -Infinity;
        for (const point of points) {
            const value = point[f] ?? 0;
            low = Math.min(low, value);
            high = Math.max(high, value);
        }
        ranges.push(high - low > 0 ? high - low : 1);
    }

    const counts = new Map<number, number>();
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
    const priors = new Map<number, number>();
    for (const [label, count] of counts) priors.set(label, count / n);

    const distance = (a: number, b: number): number => {
        let sum = 0;
        for (let f = 0; f < features; f += 1) {
            const diff = ((points[a]?.[f] ?? 0) - (points[b]?.[f] ?? 0)) / (ranges[f] ?? 1);
            sum += diff * diff;
        }
        return Math.sqrt(sum);
    };

    const weights = new Array<number>(features).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, -1, [], [], false),
        edges: [],
        description: `ReliefF starts with ${features} feature weight(s) at zero over ${n} labeled instances and k = ${k}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { features, instances: n, k, weights: [...weights], classes: [...counts.keys()] },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const own = labels[i] ?? 0;
        const others = Array.from({ length: n }, (_, j) => j)
            .filter((j) => j !== i)
            .sort((a, b) => distance(i, a) - distance(i, b) || a - b);
        const hits = others.filter((j) => labels[j] === own).slice(0, k);
        const missesByClass = new Map<number, number[]>();
        for (const label of counts.keys()) {
            if (label === own) continue;
            missesByClass.set(label, others.filter((j) => labels[j] === label).slice(0, k));
        }
        const misses = [...missesByClass.values()].flat();

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, i, [], [], false),
            edges: [],
            description: `Instance ${i} (class ${own}) is the current focus of the weight update.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { instance: i, features, k, weights: [...weights] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, i, hits, [], false),
            edges: makeEdges(i, hits, []),
            description: `Nearest hits for instance ${i}: ${hits.join(", ")}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { instance: i, features, k, hits, weights: [...weights] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, i, hits, misses, false),
            edges: makeEdges(i, hits, misses),
            description: `Nearest misses for instance ${i}: ${misses.join(", ")} across ${missesByClass.size} other class(es).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { instance: i, features, k, hits, misses, weights: [...weights] },
        };
        step += 1;

        for (let f = 0; f < features; f += 1) {
            let delta = 0;
            for (const h of hits) delta -= Math.abs((points[i]?.[f] ?? 0) - (points[h]?.[f] ?? 0)) / (ranges[f] ?? 1) / Math.max(1, hits.length);
            for (const [label, group] of missesByClass) {
                if (group.length === 0) continue;
                const share = (priors.get(label) ?? 0) / Math.max(1e-9, 1 - (priors.get(own) ?? 0));
                for (const m of group) {
                    delta += share * Math.abs((points[i]?.[f] ?? 0) - (points[m]?.[f] ?? 0)) / (ranges[f] ?? 1) / group.length;
                }
            }
            weights[f] = (weights[f] ?? 0) + delta;
        }

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, i, hits, misses, false),
            edges: makeEdges(i, hits, misses),
            description: `Updated weights after instance ${i}: ${weights.map((w) => w.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { instance: i, features, weights: [...weights] },
        };
        step += 1;
    }

    const scale = Math.max(1e-9, ...weights.map((w) => Math.abs(w)));
    for (let f = 0; f < features; f += 1) weights[f] = (weights[f] ?? 0) / scale;

    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, -1, [], [], false),
        edges: [],
        description: `Normalized the weights by their largest magnitude: ${weights.map((w) => w.toFixed(3)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { features, weights: [...weights] },
    };
    step += 1;

    const ranking = Array.from({ length: features }, (_, f) => f).sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0) || a - b);

    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, -1, [], [], false),
        edges: [],
        description: `Feature ranking by decreasing weight: ${ranking.join(", ")}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { features, weights: [...weights], ranking },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, -1, [], [], true),
        edges: [],
        description: `ReliefF finished: feature ${ranking[0] ?? 0} is the strongest with weight ${(weights[ranking[0] ?? 0] ?? 0).toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { features, weights: [...weights], ranking },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A useful feature makes an instance look like its own class and unlike other classes. ReliefF checks exactly that for every instance: it measures how far the feature moves the instance toward its nearest same-class neighbors and away from its nearest other-class neighbors, then accumulates those differences into one score per feature. Features that are noisy or irrelevant give the same average distance to hits and misses, so their scores cancel.",
        invariants: [
            "Each instance contributes once to every feature weight.",
            "Hit differences are subtracted and miss differences are added, so a feature that separates classes gains weight.",
            "Miss contributions are scaled by the class prior divided by one minus the prior of the instance's own class.",
        ],
        correctness:
            "For a feature that is independent of the label, the expected distance to a hit equals the expected distance to a miss, so its weight has expectation zero. For a feature that predicts the label, hits are closer than misses and the weight grows with the number of instances. ReliefF therefore ranks features by their average ability to discriminate near neighbors, and the normalization only rescales the ranking without changing it.",
        complexityRationale:
            "Computing every pairwise distance costs O(instances squared times features). For each instance, sorting neighbors and scanning k hits and misses per class adds O(instances times features times neighbors). The distance matrix and weights need O(instances times features) space when distances are recomputed on the fly.",
        uses: [
            "Feature selection before classification on wide tabular data",
            "Genome-wide association studies with many markers",
            "Diagnostic models where interpretable feature scores matter",
        ],
        references: [
            "Kira and Rendell, The Feature Selection Problem: Traditional Methods and a New Algorithm, 1992",
            "Kononenko, Estimating Attributes: Analysis and Extensions of RELIEF, 1994",
            "Robnik-Sikonja and Kononenko, Theoretical and Empirical Analysis of ReliefF and RReliefF, 2003",
        ],
        workedExample:
            "With four points of class 0 and four of class 1, feature 0 differs by about 0.7 between the classes but only by about 0.1 within a class. Its hit penalty is small and its miss reward is large, so it ends with the highest positive weight. A feature that is shuffled across the points gets nearly equal hit and miss differences and stays near zero.",
    },
    id: "relief-f",
    name: "ReliefF Feature Weighting",
    category: "ml-ai",
    complexity: { time: "O(n^2 d + n d k)", space: "O(n d)" },
    defaultInput: {
        points: [
            [0.1, 0.5, 0.2],
            [0.2, 0.1, 0.4],
            [0.15, 0.8, 0.1],
            [0.05, 0.3, 0.6],
            [0.9, 0.4, 0.3],
            [0.8, 0.9, 0.5],
            [0.85, 0.2, 0.2],
            [0.95, 0.6, 0.4],
        ],
        labels: [0, 0, 0, 0, 1, 1, 1, 1],
        k: 2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize every feature weight to zero and choose the neighbor count k",
        "for each labeled instance i",
        "find the k nearest instances with the same label (hits)",
        "find the k nearest instances of every other class (misses)",
        "for each feature subtract the mean hit difference and add the class-weighted mean miss difference",
        "normalize the weights by their largest magnitude",
        "rank the features by decreasing weight",
        "done: report the feature ranking",
    ],
};

export default module;
