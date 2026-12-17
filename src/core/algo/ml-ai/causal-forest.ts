/**
 * causal-forest.ts - Honest Causal Tree for a Heterogeneous Treatment Effect
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A causal forest estimates how a treatment effect changes with covariates by
 * growing trees whose splits maximize the difference in treatment effect
 * between children. This demo grows a single honest tree on one covariate:
 * one half of the data chooses the split, and the other half, never used for
 * splitting, estimates the treatment effect inside each leaf. Honesty keeps
 * the leaf estimates from inheriting the split-selection bias.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the candidate scan on one covariate
 *   Space: O(n) for the points and the per-candidate statistics
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Treated points are warm, control points are cool.
 *   - The structure sample is visited; the estimation sample stays idle.
 *   - During a candidate scan the left child is comparing and the right child
 *     is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CausalPoint {
    x: number;
    t: number;
    y: number;
}

interface CausalForestInput {
    points?: CausalPoint[];
    minLeaf?: number;
}

/** Difference in mean outcome between treated and control points. */
function effect(points: CausalPoint[], members: number[]): number {
    let treated = 0;
    let treatedSum = 0;
    let control = 0;
    let controlSum = 0;
    for (const index of members) {
        const point = points[index];
        if (!point) continue;
        if (point.t > 0) {
            treated += 1;
            treatedSum += point.y;
        } else {
            control += 1;
            controlSum += point.y;
        }
    }
    if (treated === 0 || control === 0) return 0;
    return treatedSum / treated - controlSum / control;
}

function makeEntities(
    points: CausalPoint[],
    structure: Set<number>,
    left: Set<number>,
    right: Set<number>,
    leafOf: (index: number) => string,
): VisualEntity[] {
    return points.map((point, index) => {
        let state: EntityState = structure.has(index) ? "visited" : "idle";
        if (left.has(index)) state = "comparing";
        else if (right.has(index)) state = "highlight";
        return {
            id: `point-${index}`,
            type: "node",
            label: `${point.t > 0 ? "T" : "C"}${point.y.toFixed(1)}`,
            value: point.y,
            state,
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: {
                index,
                treatment: point.t,
                structure: structure.has(index),
                leaf: leafOf(index),
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CausalForestInput | null) ?? {};
    const points: CausalPoint[] =
        Array.isArray(task.points) && task.points.length > 1
            ? task.points
                  .slice(0, 60)
                  .map((p) => ({
                      x: Number(p.x) || 0,
                      t: Number(p.t) > 0 ? 1 : 0,
                      y: Number(p.y) || 0,
                  }))
            : Array.from({ length: 16 }, (_, i) => ({
                  x: i,
                  t: (i * 7) % 16 < 8 ? 1 : 0,
                  y: 0.5 * i + (i < 8 ? 0 : 3) * ((i * 7) % 16 < 8 ? 1 : 0) + 0.2 * Math.sin(i),
              }));
    const minLeaf = Math.max(1, Math.floor(Number(task.minLeaf ?? 1)) || 1);
    const structureIndices: number[] = [];
    const estimationIndices: number[] = [];
    points.forEach((_, i) => {
        if (Math.floor(i / 2) % 2 === 0) structureIndices.push(i);
        else estimationIndices.push(i);
    });
    const structure = new Set(structureIndices);
    const effectAll = effect(points, structureIndices);
    const xs = [...new Set(structureIndices.map((i) => points[i]!.x))].sort((a, b) => a - b);
    const thresholds: number[] = [];
    for (let i = 0; i + 1 < xs.length; i += 1) {
        thresholds.push(((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2);
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(points, new Set(), new Set(), new Set(), () => "none"),
        edges: [],
        description: `Read ${points.length} points with a binary treatment and a real outcome; the pooled effect estimate is ${effectAll.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            structureCount: structureIndices.length,
            estimationCount: estimationIndices.length,
            pooledEffect: effectAll,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, structure, new Set(), new Set(), () => "none"),
        edges: [],
        description: `Split into ${structureIndices.length} structure points and ${estimationIndices.length} estimation points; only the structure sample chooses the threshold.`,
        codeLineNumber: 1,
        layout: "point",
        meta: {
            structureIndices: [...structureIndices],
            estimationIndices: [...estimationIndices],
            pooledEffect: effectAll,
        },
    };
    step += 1;

    let bestThreshold = thresholds[0] ?? 0;
    let bestScore = -Infinity;
    let bestLeft = new Set<number>();
    let bestRight = new Set<number>();
    let bestLeftEffect = 0;
    let bestRightEffect = 0;

    for (const threshold of thresholds) {
        const left = new Set(structureIndices.filter((i) => points[i]!.x <= threshold));
        const right = new Set(structureIndices.filter((i) => points[i]!.x > threshold));
        if (left.size < minLeaf || right.size < minLeaf) continue;
        const leftEffect = effect(points, [...left]);
        const rightEffect = effect(points, [...right]);
        const score =
            left.size * (leftEffect - effectAll) ** 2 + right.size * (rightEffect - effectAll) ** 2;

        yield {
            stepNumber: step,
            entities: makeEntities(points, structure, left, right, () => "none"),
            edges: [],
            description: `Threshold ${threshold.toFixed(2)}: left effect ${leftEffect.toFixed(3)} on ${left.size} points, right effect ${rightEffect.toFixed(3)} on ${right.size}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                threshold,
                leftEffect,
                rightEffect,
                leftSize: left.size,
                rightSize: right.size,
                pooledEffect: effectAll,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(points, structure, left, right, () => "none"),
            edges: [],
            description: `Split score ${score.toFixed(3)}${score > bestScore ? " - new best" : ""}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { threshold, leftEffect, rightEffect, score, pooledEffect: effectAll },
        };
        step += 1;

        if (score > bestScore) {
            bestScore = score;
            bestThreshold = threshold;
            bestLeft = left;
            bestRight = right;
            bestLeftEffect = leftEffect;
            bestRightEffect = rightEffect;
        }
    }

    const splitFound = Number.isFinite(bestScore);
    const keptThreshold = splitFound ? bestThreshold : null;
    yield {
        stepNumber: step,
        entities: makeEntities(points, structure, bestLeft, bestRight, (i) =>
            !splitFound
                ? "none"
                : structure.has(i)
                  ? points[i]!.x <= bestThreshold
                      ? "left"
                      : "right"
                  : "none",
        ),
        edges: [],
        description: splitFound
            ? `Keep threshold ${bestThreshold.toFixed(2)} with score ${bestScore.toFixed(3)}; the structure sample is now exhausted.`
            : `No threshold satisfies minLeaf = ${minLeaf}; keep the tree as a single leaf.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            threshold: keptThreshold,
            score: splitFound ? bestScore : 0,
            leftEffect: bestLeftEffect,
            rightEffect: bestRightEffect,
            pooledEffect: effectAll,
        },
    };
    step += 1;

    const estimationLeft = splitFound
        ? estimationIndices.filter((i) => points[i]!.x <= bestThreshold)
        : estimationIndices;
    const estimationRight = splitFound
        ? estimationIndices.filter((i) => points[i]!.x > bestThreshold)
        : [];
    const leafLeft = effect(points, estimationLeft);
    const leafRight = effect(points, estimationRight);
    yield {
        stepNumber: step,
        entities: makeEntities(points, new Set(), new Set(), new Set(), (i) => {
            if (!estimationIndices.includes(i)) return "none";
            if (!splitFound) return "single";
            return points[i]!.x <= bestThreshold ? "left" : "right";
        }),
        edges: [],
        description: splitFound
            ? `On the untouched estimation sample the left leaf effect is ${leafLeft.toFixed(3)} (${estimationLeft.length} points) and the right is ${leafRight.toFixed(3)} (${estimationRight.length}).`
            : `No split, so the estimation sample is a single leaf with effect ${leafLeft.toFixed(3)} (${estimationLeft.length} points).`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            threshold: keptThreshold,
            leftEffect: leafLeft,
            rightEffect: leafRight,
            leftCount: estimationLeft.length,
            rightCount: estimationRight.length,
        },
    };
    step += 1;

    const total = Math.max(1, estimationLeft.length + estimationRight.length);
    const ate = (estimationLeft.length * leafLeft + estimationRight.length * leafRight) / total;
    yield {
        stepNumber: step,
        entities: makeEntities(points, new Set(), new Set(), new Set(), (i) =>
            !estimationIndices.includes(i)
                ? "none"
                : !splitFound
                  ? "single"
                  : points[i]!.x <= bestThreshold
                    ? "left"
                    : "right",
        ),
        edges: [],
        description: `Weight the leaf effects by leaf size to estimate the average treatment effect: ${ate.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            threshold: keptThreshold,
            leftEffect: leafLeft,
            rightEffect: leafRight,
            ate,
            leftWeight: estimationLeft.length / total,
            rightWeight: estimationRight.length / total,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, new Set(), new Set(), new Set(), (i) =>
            !estimationIndices.includes(i)
                ? "none"
                : !splitFound
                  ? "single"
                  : points[i]!.x <= bestThreshold
                    ? "left"
                    : "right",
        ),
        edges: [],
        description: splitFound
            ? `Done: honest causal tree with one split at ${bestThreshold.toFixed(2)} and ATE ${ate.toFixed(3)}.`
            : `Done: honest causal tree with no admissible split and ATE ${ate.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            threshold: keptThreshold,
            score: splitFound ? bestScore : 0,
            leftEffect: leafLeft,
            rightEffect: leafRight,
            ate,
            structureIndices: [...structureIndices],
            estimationIndices: [...estimationIndices],
            points: points.map((p) => ({ x: p.x, t: p.t, y: p.y })),
            pooledEffect: effectAll,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A randomized trial tells you the average effect of a treatment, but the effect may be much larger for some people than others. A causal forest looks for subgroups where the effect differs by splitting the data, but it must avoid the trap of choosing splits that look good only because they fit noise. Honesty solves this by choosing splits on one half of the data and measuring effects on the other half, which has never influenced the split.",
        invariants: [
            "The estimation sample never participates in threshold selection.",
            "Each candidate split compares treatment effects, not raw outcomes, between children.",
            "The final average treatment effect is a size-weighted average of disjoint leaf effects.",
        ],
        correctness:
            "Within the structure sample the pooled effect is the difference in means between treated and control. For a threshold the score is the size-weighted squared deviation of the two child effects from that pooled value, which is the reduction in the treatment-effect sum of squares from splitting. Choosing the maximum over all thresholds is therefore a greedy least-squares split. Because the estimation sample is independent of that choice, its leaf means are unbiased for the conditional effects, and weighting them by leaf size gives an unbiased estimate of the overall effect for the tree partition.",
        complexityRationale:
            "Sorting the distinct covariate values costs O(n log n); each candidate threshold is scored by scanning its children, and prefix sums would make the scan linear, so the displayed version is O(n log n) for one covariate. Space is O(n) for the points, the index sets, and the per-candidate statistics.",
        uses: [
            "Estimating heterogeneous treatment effects in clinical trials",
            "Uplift modeling for targeted marketing campaigns",
            "Policy evaluation where the effect of a program varies by group",
        ],
        references: [
            "Athey, Imbens, and Wager, Estimating Treatment Effects with Causal Forests: An Application, Observational Studies 2019",
            "Wager and Athey, Estimation and Inference of Heterogeneous Treatment Effects using Random Forests, JASA 2018",
            "Athey and Imbens, Recursive Partitioning for Heterogeneous Causal Effects, PNAS 2016",
        ],
        workedExample:
            "With sixteen points the effect is zero below x = 8 and 3 above it. The structure sample can only place thresholds between its own x values, so it picks 8.5, where the left effect is near 0 and the right near 3. The estimation sample then measures both leaves without having influenced that choice and reports an ATE near 1.5.",
    },
    id: "causal-forest",
    name: "Causal Forest (Honest Splitting)",
    category: "ml-ai",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { minLeaf: 1 },
    visualType: "point",
    run,
    pseudocode: [
        "read the points with treatment and outcome",
        "split into a structure sample and an estimation sample",
        "for each candidate threshold on the structure sample",
        "compute the treatment effect in each child and score the split",
        "keep the threshold with the highest score",
        "estimate the leaf effects on the estimation sample",
        "average the leaf effects weighted by leaf size",
        "done: report the estimated average treatment effect",
    ],
};

export default module;
