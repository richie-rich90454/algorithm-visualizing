/**
 * smote-oversampling.ts - Synthetic Minority Oversampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SMOTE balances a two-class data set without duplicating minority points. For
 * each minority point it finds its k nearest minority neighbors, picks one of
 * them, draws a mixing weight between zero and one, and places a new point on
 * the segment joining the pair. The new point therefore lies inside the region
 * the minority class already occupies, which gives a classifier denser and
 * smoother decision boundaries than plain replication. A seeded generator makes
 * every run repeatable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^2) to rank minority neighbors plus O(s * k) for s new points
 *   Space: O(m * k) for the neighbor lists and O(n + s) for the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Majority points are dim, minority points are active, and the pair being
 *     interpolated is highlighted.
 *   - Edges connect the source to its k nearest minority neighbors; the chosen
 *     neighbor is drawn on the path state.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SmoteInput {
    points?: number[][];
    labels?: number[];
    k?: number;
    targetRatio?: number;
    seed?: number;
}

interface Sample {
    x: number;
    y: number;
    label: number;
    synthetic: boolean;
    source: number;
    neighbor: number;
    lambda: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Euclidean distance between two samples. */
function distance(a: Sample, b: Sample): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The k nearest minority samples of the given index, excluding itself. */
export function nearestMinority(samples: Sample[], index: number, k: number): number[] {
    const target = samples[index];
    if (!target) {
        return [];
    }
    return samples
        .map((sample, other) => ({ other, d: distance(target, sample) }))
        .filter((entry) => entry.other !== index && samples[entry.other]?.label === 1 && !samples[entry.other]?.synthetic)
        .sort((a, b) => a.d - b.d || a.other - b.other)
        .slice(0, k)
        .map((entry) => entry.other);
}

function makeNodes(samples: Sample[], active: number, chosen: number, final: boolean): VisualEntity[] {
    return samples.map((sample, index) => {
        let state: EntityState;
        if (final) {
            state = "sorted";
        } else if (index === active) {
            state = "highlight";
        } else if (index === chosen) {
            state = "comparing";
        } else if (sample.synthetic) {
            state = "swapped";
        } else if (sample.label === 1) {
            state = "active";
        } else {
            state = "idle";
        }
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: sample.synthetic ? "new" : sample.label === 1 ? "minor" : "major",
            value: `(${sample.x.toFixed(2)}, ${sample.y.toFixed(2)})`,
            state,
            x: sample.x,
            y: sample.y,
            width: 0,
            height: 0,
            metadata: {
                index,
                label: sample.label,
                synthetic: sample.synthetic,
                source: sample.source,
                neighbor: sample.neighbor,
                lambda: sample.lambda,
            },
        };
    });
}

function neighborEdges(neighbors: number[], source: number, chosen: number): VisualEdge[] {
    return neighbors.map((neighbor) => ({
        id: `edge-${source}-${neighbor}`,
        sourceId: `point-${source}`,
        targetId: `point-${neighbor}`,
        label: "",
        state: neighbor === chosen ? "path" : "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SmoteInput | null) ?? {};
    const rawPoints =
        Array.isArray(task.points) && task.points.length >= 3
            ? task.points
            : [
                  [2.0, 2.0],
                  [2.4, 1.8],
                  [1.8, 2.5],
                  [2.6, 2.3],
                  [2.1, 1.6],
                  [1.6, 1.9],
                  [2.8, 2.1],
                  [2.2, 2.7],
                  [0.2, 0.3],
                  [0.5, -0.2],
                  [-0.3, 0.6],
                  [0.1, 0.9],
              ];
    const rawLabels =
        Array.isArray(task.labels) && task.labels.length === rawPoints.length
            ? task.labels
            : [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1];
    const samples: Sample[] = rawPoints.map((pair, index) => ({
        x: pair[0] ?? 0,
        y: pair[1] ?? 0,
        label: (rawLabels[index] ?? 0) === 1 ? 1 : 0,
        synthetic: false,
        source: -1,
        neighbor: -1,
        lambda: 0,
    }));
    const minority = samples.filter((sample) => sample.label === 1).length;
    const majority = samples.length - minority;
    const k = Math.max(1, Math.min(minority - 1 || 1, Math.floor(task.k ?? 2)));
    const ratio = typeof task.targetRatio === "number" && task.targetRatio > 0 ? task.targetRatio : 1;
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 7)) || 7);
    const rng = makeRng(seed);
    const target = Math.min(minority + 3 * Math.max(1, majority), Math.max(minority, Math.round(ratio * majority)));
    const needed = minority >= 2 ? Math.max(0, target - minority) : 0;
    const minorityIndices = samples
        .map((sample, index) => (sample.label === 1 ? index : -1))
        .filter((index) => index >= 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(samples, -1, -1, false),
        edges: [],
        description: `${samples.length} points: ${minority} minority and ${majority} majority, k = ${k}, target ratio ${ratio}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { points: samples.length, minority, majority, k, target, seed },
    };
    step += 1;

    let created = 0;
    for (let round = 0; round < needed; round += 1) {
        const sourceIndex = minorityIndices[round % minorityIndices.length] ?? 0;
        const neighbors = nearestMinority(samples, sourceIndex, k);
        yield {
            stepNumber: step,
            entities: makeNodes(samples, sourceIndex, -1, false),
            edges: neighborEdges(neighbors, sourceIndex, -1),
            description: `Minority point ${sourceIndex} has ${neighbors.length} nearest minority neighbors: ${neighbors.join(", ")}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { round, source: sourceIndex, neighbors: neighbors.slice() },
        };
        step += 1;

        const chosen = neighbors[Math.floor(rng() * neighbors.length)] ?? sourceIndex;
        yield {
            stepNumber: step,
            entities: makeNodes(samples, sourceIndex, chosen, false),
            edges: neighborEdges(neighbors, sourceIndex, chosen),
            description: `Choose neighbor ${chosen} at random from the neighbor list.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { round, source: sourceIndex, chosen },
        };
        step += 1;

        const lambda = rng();
        yield {
            stepNumber: step,
            entities: makeNodes(samples, sourceIndex, chosen, false),
            edges: neighborEdges(neighbors, sourceIndex, chosen),
            description: `Draw the mixing weight lambda = ${lambda.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { round, source: sourceIndex, chosen, lambda },
        };
        step += 1;

        const from = samples[sourceIndex]!;
        const to = samples[chosen] ?? from;
        samples.push({
            x: from.x + lambda * (to.x - from.x),
            y: from.y + lambda * (to.y - from.y),
            label: 1,
            synthetic: true,
            source: sourceIndex,
            neighbor: chosen,
            lambda,
        });
        created += 1;
        yield {
            stepNumber: step,
            entities: makeNodes(samples, -1, -1, false),
            edges: [],
            description: `Add synthetic minority point ${samples.length - 1} between ${sourceIndex} and ${chosen}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { round, created, minority: minority + created, target },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(samples, -1, -1, false),
            edges: [],
            description: `${minority + created} minority points now; ${Math.max(0, target - minority - created)} still to create.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { round, created, minority: minority + created, target },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(samples, -1, -1, false),
        edges: [],
        description: `Original points are untouched; only ${created} synthetic minority points were appended.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { originals: samples.length - created, synthetic: created },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(samples, -1, -1, true),
        edges: [],
        description: `Done: ${samples.length} points with ${minority + created} minority and ${majority} majority.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { points: samples.length, minority: minority + created, majority, created, converged: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Duplicating minority examples does not add information: the classifier sees the same point twice. SMOTE instead invents points between a minority example and one of its minority neighbors. The new point inherits the minority label but sits in a slightly different place, so the minority region becomes a denser cloud rather than a set of repeated spikes.",
        invariants: [
            "Every synthetic point lies on the segment between two original minority points.",
            "The mixing weight stays in the closed interval from zero to one, so no point leaves the segment.",
            "Original points are never moved, relabeled, or removed.",
        ],
        correctness:
            "By construction the new coordinate is a convex combination of two minority points, so it belongs to the convex hull of the minority class and keeps the minority label. Choosing the neighbor among the k nearest minority points restricts the interpolation to a local region, which is the stated intent of the method. The count of added points is exactly the difference between the target size and the current minority size, so the final ratio matches the request unless the target is capped.",
        complexityRationale:
            "Ranking neighbors for each of the m minority points costs O(m^2) distance evaluations in this dense implementation, and creating s points costs O(s * k) to scan a neighbor list. The neighbor lists take O(m * k) space and the point set takes O(n + s).",
        uses: [
            "Credit fraud detection where fraudulent cases are rare",
            "Medical diagnosis with few positive examples",
            "Any tabular classifier hurt by class imbalance",
        ],
        references: [
            "Chawla, Bowyer, Hall, and Kegelmeyer, SMOTE: Synthetic Minority Over-sampling Technique, JAIR 2002",
            "He and Garcia, Learning from Imbalanced Data, IEEE TKDE 2009",
        ],
        workedExample:
            "A minority point at (0.2, 0.3) has neighbors (0.5, -0.2) and (-0.3, 0.6). If the second neighbor is chosen and lambda is 0.25, the new point is (0.2, 0.3) + 0.25 * (-0.5, 0.3) = (0.075, 0.375), which lies on the segment and carries the minority label.",
    },
    id: "smote-oversampling",
    name: "SMOTE Oversampling",
    category: "ml-ai",
    complexity: { time: "O(m^2 + s * k)", space: "O(m * k + n)" },
    defaultInput: {
        points: [
            [2.0, 2.0],
            [2.4, 1.8],
            [1.8, 2.5],
            [2.6, 2.3],
            [2.1, 1.6],
            [1.6, 1.9],
            [2.8, 2.1],
            [2.2, 2.7],
            [0.2, 0.3],
            [0.5, -0.2],
            [-0.3, 0.6],
            [0.1, 0.9],
        ],
        labels: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1],
        k: 2,
        targetRatio: 1,
        seed: 7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the labeled points, the neighbor count k, and the target ratio",
        "for each minority point find its k nearest minority neighbors",
        "pick one of those neighbors at random",
        "draw a mixing weight lambda uniformly between zero and one",
        "place a synthetic point at x plus lambda times the neighbor minus x",
        "repeat until the minority class reaches the target size",
        "leave every original point unchanged",
        "done: report the enlarged minority class",
    ],
};

export default module;
