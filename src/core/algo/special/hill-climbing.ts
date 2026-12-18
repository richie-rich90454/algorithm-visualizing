/**
 * hill-climbing.ts – Hill Climbing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hill climbing is a local search: from a candidate solution it always moves
 * to the best neighbor, repeating until no neighbor improves. It is fast
 * and simple but greedy – it happily gets stuck in a local optimum, which is
 * exactly why stochastic methods (simulated annealing) were invented.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × neighbors per step)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current position is a bar/cell.
 *   - Each improvement step is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Always move uphill" is the entire idea (and its weakness).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a row of cells showing the objective values visited.
 *
 * @param values The objective values.
 * @param active The current step.
 * @returns Cell entities in a single row.
 */
function makeCells(values: number[], active = -1): VisualEntity[] {
    return values.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: value.toFixed(1),
        value,
        state: (index === active ? "comparing" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Hill Climbing generator.
 *
 * @param input `{ steps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number } | null) ?? {};
    const steps = typeof task.steps === "number" ? task.steps : 10;

    let step = 0;
    const visited: number[] = [];

    // Objective: f(x) = -x² + 6x (a parabola with a peak at x = 3).
    const objective = (x: number): number => -x * x + 6 * x;

    // Frame 0: start at the left edge.
    let x = 0;
    let value = objective(x);
    visited.push(value);

    yield {
        stepNumber: step,
        entities: makeCells(visited, 0),
        edges: [],
        description: `Hill climbing from x=0 (f=${value.toFixed(1)}).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { x, value },
    };
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        // Evaluate the two neighbors.
        const left = objective(x - 1);
        const right = objective(x + 1);
        const bestNeighbor = Math.max(left, right);
        const bestX = left >= right ? x - 1 : x + 1;

        yield {
            stepNumber: step,
            entities: makeCells(visited, visited.length - 1),
            edges: [],
            description: `Neighbors of x=${x}: left ${left.toFixed(1)}, right ${right.toFixed(1)}, best ${bestNeighbor.toFixed(1)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { x, left, right },
        };
        step += 1;

        // Move if the neighbor improves.
        if (bestNeighbor > value) {
            x = bestX;
            value = bestNeighbor;
        } else {
            // Stuck at a peak (local optimum).
            yield {
                stepNumber: step,
                entities: makeCells(visited, visited.length - 1),
                edges: [],
                description: `Stuck at x=${x} (f=${value.toFixed(1)}) – no neighbor improves.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { x, value, peak: true },
            };
            step += 1;
            break;
        }

        visited.push(value);
        yield {
            stepNumber: step,
            entities: makeCells(visited, visited.length - 1),
            edges: [],
            description: `Moved to x=${x} (f=${value.toFixed(1)}).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { x, value },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(visited),
        edges: [],
        description: `Hill climbing finished at x=${x} with f=${value.toFixed(1)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { x, value },
    };
}

/** The Hill Climbing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hill climbing is a local search that evaluates neighboring solutions and moves to the best one that improves the objective. It repeats until no neighbor is better, at which point it has reached a local optimum. It is fast and simple but greedy, so it can get stuck on a peak that is not the global best.",
        invariants: [
            "The objective value never decreases from one step to the next.",
            "The search stops only when no immediate neighbor improves the objective.",
            "Each visited position is recorded in order.",
        ],
        correctness:
            "Because the algorithm accepts only improving moves and the objective is bounded above, it terminates at a point where no neighbor is better, a local optimum. It does not promise a global optimum. For the demo's concave parabola the local peak at x=3 is also the global maximum, but on a rugged landscape the result would depend on the start.",
        complexityRationale:
            "Each iteration evaluates a constant number of neighbors, two in one dimension, so s steps cost O(s·neighbors). Only the current position, the best value and the visited history are kept; working space is O(1) beyond the history.",
        uses: [
            "Optimization when the search space is large or poorly understood",
            "Routing and scheduling heuristics",
            "Tuning controller parameters and solving constraint puzzles",
            "A baseline for more robust local-search methods and game AI",
        ],
        references: [
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 4",
            "Aarts and Lenstra, Local Search in Combinatorial Optimization, 1997",
        ],
        workedExample:
            "For f(x)=-x^2+6x starting at x=0 (f=0), the neighbors give f(-1)=-7 and f(1)=5, so move to x=1. Next f(2)=8 beats f(0)=0, so move to x=2. Then f(3)=9 beats f(1)=5, so move to x=3. Both neighbors of 3 give 8, which is worse, so stop at the peak x=3, f=9.",
    },
    id: "hill-climbing",
    name: "Hill Climbing",
    category: "math",
    complexity: { time: "O(steps·neighbors)", space: "O(1)" },
    defaultInput: { steps: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize search at x=0 evaluating f(x)=-x^2+6x",
        "examine neighbor candidates around current x",
        "move to the neighbor with highest fitness",
        "if no neighbor improves then mark peak reached",
        "record visited fitness values and repeat until step limit or local peak; done: search finished at local maximum",
    ],
};

export default module;
