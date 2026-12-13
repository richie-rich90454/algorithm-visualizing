/**
 * early-exit.ts - Early Exit Inference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An early-exit network has several classifiers attached to increasing depths
 * of one backbone. For each input the exits are evaluated in order, and the
 * first one whose confidence clears a threshold decides the answer, so easy
 * inputs stop at a cheap exit while hard ones continue deeper. The average
 * cost is the expected number of layers spent per input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples * exits)
 *   Space: O(samples * exits)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per exit shows its confidence for the current sample.
 *   - The chosen exit is yellow; exits that passed but were skipped are green.
 *   - meta carries the routes, costs, and exit counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EarlyExitInput {
    confidences: number[][];
    exitCosts: number[];
    threshold: number;
}

function makeEntities(values: number[], chosen: number, passing: boolean[], label: string): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (index === chosen) state = "pivot";
        else if (passing[index]) state = "sorted";
        return {
            id: `exit-${index}`,
            type: "bar" as const,
            label: `${label}${index}: ${value.toFixed(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { exit: index, passing: passing[index] ?? false },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<EarlyExitInput> | null) ?? {};
    const confidences = Array.isArray(task.confidences) && task.confidences.length > 0
        ? task.confidences.map((row) => row.map((value) => Math.min(1, Math.max(0, Number(value) || 0))))
        : [[0.55, 0.92, 0.97], [0.95, 0.98, 0.99], [0.4, 0.6, 0.9], [0.7, 0.85, 0.95], [0.3, 0.5, 0.75]];
    const exits = confidences[0]?.length ?? 1;
    const exitCosts = Array.isArray(task.exitCosts) && task.exitCosts.length === exits
        ? task.exitCosts.map((value) => Math.max(1, Number(value) || 1))
        : Array.from({ length: exits }, (_, index) => index + 1);
    const threshold = typeof task.threshold === "number" ? task.threshold : 0.8;

    const counts = new Array(exits).fill(0) as number[];
    const routes: number[] = [];
    let totalCost = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(confidences[0] ?? [], -1, new Array(exits).fill(false), "e"),
        edges: [],
        description: `Read ${confidences.length} samples with ${exits} exits, threshold ${threshold}, and costs ${exitCosts.join(", ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { samples: confidences.length, exits, threshold, exitCosts: [...exitCosts] },
    };
    step += 1;

    for (let s = 0; s < confidences.length; s += 1) {
        const row = confidences[s] as number[];
        const passing = row.map((value) => value >= threshold);

        yield {
            stepNumber: step,
            entities: makeEntities(row, -1, new Array(exits).fill(false), "e"),
            edges: [],
            description: `Sample ${s + 1}: confidences ${row.map((value) => value.toFixed(2)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { sample: s, confidences: [...row] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(row, -1, passing, "e"),
            edges: [],
            description: `Scanning exits in order; ${passing.map((value, index) => (value ? index : -1)).filter((index) => index >= 0).join(", ") || "none"} clear the threshold.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { sample: s, passing },
        };
        step += 1;

        let route = row.findIndex((value) => value >= threshold);
        if (route < 0) route = exits - 1;
        routes.push(route);

        yield {
            stepNumber: step,
            entities: makeEntities(row, route, passing, "e"),
            edges: [],
            description: `Sample ${s + 1} is routed to exit ${route} at confidence ${(row[route] ?? 0).toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { sample: s, route, confidence: row[route] ?? 0 },
        };
        step += 1;

        const cost = exitCosts[route] ?? exits;
        totalCost += cost;
        counts[route] = (counts[route] ?? 0) + 1;

        yield {
            stepNumber: step,
            entities: makeEntities(row, route, passing, "e"),
            edges: [],
            description: `Sample ${s + 1} costs ${cost} layer units; running total ${totalCost}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { sample: s, route, cost, totalCost, counts: [...counts] },
        };
        step += 1;
    }

    const averageCost = totalCost / Math.max(1, confidences.length);
    yield {
        stepNumber: step,
        entities: makeEntities(counts.map((value) => value), -1, counts.map((value) => value > 0), "count"),
        edges: [],
        description: `Exit counts ${counts.join(", ")} give an average cost of ${averageCost.toFixed(3)} layer units.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { counts: [...counts], totalCost, averageCost, routes: [...routes] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(counts.map((value) => value), -1, counts.map((value) => value > 0), "count"),
        edges: [],
        description: `Done: ${confidences.length} samples routed with average cost ${averageCost.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { counts: [...counts], totalCost, averageCost, routes: [...routes], threshold },
    };
}

const module: AlgorithmModule = {
    id: "early-exit",
    name: "Early Exit Inference",
    category: "ml-ai",
    complexity: { time: "O(samples * exits)", space: "O(samples * exits)" },
    defaultInput: {
        confidences: [[0.55, 0.92, 0.97], [0.95, 0.98, 0.99], [0.4, 0.6, 0.9], [0.7, 0.85, 0.95], [0.3, 0.5, 0.75]],
        exitCosts: [1, 2, 3],
        threshold: 0.8,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the exit confidences, costs, and threshold",
        "for each sample",
        "scan the exits in order",
        "stop at the first exit whose confidence clears the threshold",
        "if none clears it route to the last exit and charge its cost",
        "accumulate the exit counts and the total cost",
        "done: report the routing table and the average cost",
    ],
    education: {
        intuition:
            "Most inputs are easy, and a shallow classifier already handles them confidently. Instead of always paying for the deepest layer, check the exits in order and leave as soon as one is sure enough. The threshold controls the tradeoff: a low value saves compute but risks wrong answers, and a high value behaves like the full model.",
        invariants: [
            "Every sample is assigned exactly one exit.",
            "The chosen exit is the first one at or above the threshold, or the last exit when none is.",
            "The cost charged to a sample depends only on its chosen exit.",
        ],
        correctness:
            "By construction the scan returns the smallest exit index whose confidence passes, so no cheaper exit would have satisfied the requirement for that sample. When no exit passes, the last exit is the only remaining option and provides the final prediction. Summing the per-sample costs and dividing by the number of samples gives the exact average cost of the routing policy.",
        complexityRationale:
            "Each sample may inspect every exit once, so the scan is O(exits) per sample and O(samples * exits) in total. The confidence table is the only sizeable storage, giving the same bound in space; the counts and routes are O(exits + samples).",
        uses: [
            "Speeding up inference for large transformer models",
            "Latency-sensitive deployment on edge devices",
            "Adaptive compute budgets in cascaded classifiers",
        ],
        references: [
            "Teerapittayanon, McDanel, and Kung, BranchyNet: Fast Inference via Early Exiting from Deep Neural Networks, ICPR 2016",
            "Schuster et al., Confident Adaptive Language Modeling, NeurIPS 2022",
        ],
        workedExample:
            "With threshold 0.8 and three exits, a sample with confidences 0.55, 0.92, 0.97 stops at exit 2, the second one, and pays cost 2. A sample with 0.3, 0.5, 0.75 passes nothing and falls through to exit 3, paying cost 3. Averaging over five samples gives the reported cost.",
    },
};

export default module;
