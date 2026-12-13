/**
 * stress-majorization-layout.ts – Stress Majorization (SMACOF) Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stress majorization draws a graph so that Euclidean distances between
 * vertices approximate their graph-theoretic distances. It first computes
 * all-pairs shortest paths and turns each distance into an ideal length with a
 * weight inversely proportional to its square. Then it repeatedly applies the
 * SMACOF update: every vertex moves to the weighted average of the positions
 * its neighbors would like it to have, which is the exact minimizer of a
 * quadratic majorizer of the stress function. Because each step minimizes an
 * upper bound, the stress can only decrease, so the iteration converges
 * monotonically to a local minimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · (V + E) + iterations · V^2) – BFS from every vertex, then
 *          one all-pairs sweep per iteration
 *   Space: O(V^2) for distances, ideals, weights, and positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are drawn at their current coordinates (point layout).
 *   - Vertices still being moved are ORANGE (visited); the settled drawing is
 *     GREEN (sorted).
 *   - meta reports the stress, iteration number, and vertex count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The stress is non-increasing across iterations.
 *   - The drawing is invariant to rotation and translation of the solution.
 *   - Disconnected pairs get a finite ideal length so the system stays defined.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

type Pt = { x: number; y: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            idealLength?: number;
            iterations?: number;
        } | null) ?? {};
    const graph = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["B", "C"],
    };
    const L0 = Number(task.idealLength ?? 60) > 0 ? Number(task.idealLength ?? 60) : 60;
    const maxIterations = Math.max(1, Math.min(60, Math.floor(Number(task.iterations ?? 6)) || 6));
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const adjacency: number[][] = labels.map(() => []);
    const seen = new Set<string>();
    const edgePairs: Array<[number, number]> = [];
    for (const [u, list] of Object.entries(graph)) {
        const i = indexOf.get(u);
        if (i === undefined) continue;
        for (const v of list) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) continue;
            const key = i < j ? `${i}-${j}` : `${j}-${i}`;
            if (!seen.has(key)) {
                seen.add(key);
                edgePairs.push([Math.min(i, j), Math.max(i, j)]);
            }
            if (!adjacency[i]!.includes(j)) adjacency[i]!.push(j);
            if (!adjacency[j]!.includes(i)) adjacency[j]!.push(i);
        }
    }
    const edges = edgePairs.map(([a, b]) => ({
        id: `edge-${labels[a]}-${labels[b]}`,
        sourceId: `node-${labels[a]}`,
        targetId: `node-${labels[b]}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));

    let step = 0;
    const frame = (
        pos: Pt[],
        description: string,
        codeLineNumber: number,
        stressValue: number,
        iteration: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: labels.map((label, i) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: [pos[i]?.x ?? 0, pos[i]?.y ?? 0],
            state: states.get(i) ?? "unvisited",
            x: pos[i]?.x ?? 0,
            y: pos[i]?.y ?? 0,
            width: 0,
            height: 0,
            metadata: { label, index: i },
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "point",
        meta: { stress: Number(stressValue.toFixed(6)), iteration, n, idealLength: L0 },
    });

    if (n === 0) {
        yield frame([], "Empty graph – nothing to lay out.", 0, 0, 0);
        return;
    }

    const dist: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
    );
    for (let source = 0; source < n; source += 1) {
        const queue = [source];
        const seenDistance = new Array<boolean>(n).fill(false);
        seenDistance[source] = true;
        while (queue.length > 0) {
            const u = queue.shift()!;
            for (const v of adjacency[u] ?? []) {
                if (seenDistance[v]) continue;
                seenDistance[v] = true;
                dist[source]![v] = (dist[source]![u] ?? 0) + 1;
                dist[v]![source] = dist[source]![v]!;
                queue.push(v);
            }
        }
    }
    let maxFinite = 1;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (Number.isFinite(dist[i]![j]!)) maxFinite = Math.max(maxFinite, dist[i]![j]!);
        }
    }

    const ideal: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const weight: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const d = Number.isFinite(dist[i]![j]!) ? dist[i]![j]! : maxFinite + 1;
            const value = L0 * d;
            ideal[i]![j] = value;
            ideal[j]![i] = value;
            const w = 1 / (value * value);
            weight[i]![j] = w;
            weight[j]![i] = w;
        }
    }

    const stressOf = (pos: Pt[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const dx = (pos[i]?.x ?? 0) - (pos[j]?.x ?? 0);
                const dy = (pos[i]?.y ?? 0) - (pos[j]?.y ?? 0);
                const actual = Math.hypot(dx, dy);
                const diff = actual - (ideal[i]![j] ?? 0);
                total += (weight[i]![j] ?? 0) * diff * diff;
            }
        }
        return total;
    };

    const radius = (L0 * n) / (2 * Math.PI);
    const pos: Pt[] = labels.map((_, i) => ({
        x: radius * Math.cos((2 * Math.PI * i) / n),
        y: radius * Math.sin((2 * Math.PI * i) / n),
    }));

    yield frame(
        pos,
        `All-pairs BFS distances computed on ${n} vertices and ${edgePairs.length} edges.`,
        0,
        stressOf(pos),
        0,
    );
    step += 1;
    yield frame(
        pos,
        `Ideal lengths L(i,j) = ${L0}·d(i,j); weights w(i,j) = 1/L(i,j)^2.`,
        1,
        stressOf(pos),
        0,
    );
    step += 1;
    yield frame(
        pos,
        "Placed the vertices on a circle as the initial layout.",
        2,
        stressOf(pos),
        0,
        new Map(labels.map((_, i) => [i, "visited" as EntityState])),
    );
    step += 1;

    let iteration = 0;
    let previous = stressOf(pos);
    for (let k = 0; k < maxIterations; k += 1) {
        iteration = k + 1;
        yield frame(
            pos,
            `Iteration ${iteration}: moving every vertex toward its weighted target.`,
            3,
            previous,
            iteration,
        );
        step += 1;

        const next: Pt[] = pos.map((point) => ({ ...point }));
        for (let i = 0; i < n; i += 1) {
            let numX = 0;
            let numY = 0;
            let denominator = 0;
            for (let j = 0; j < n; j += 1) {
                if (i === j) continue;
                const dx = (pos[i]?.x ?? 0) - (pos[j]?.x ?? 0);
                const dy = (pos[i]?.y ?? 0) - (pos[j]?.y ?? 0);
                const length = Math.max(1e-9, Math.hypot(dx, dy));
                const w = weight[i]![j] ?? 0;
                const target = ideal[i]![j] ?? 0;
                numX += w * ((pos[j]?.x ?? 0) + (target * dx) / length);
                numY += w * ((pos[j]?.y ?? 0) + (target * dy) / length);
                denominator += w;
            }
            if (denominator > 0) {
                next[i] = { x: numX / denominator, y: numY / denominator };
            }
        }
        for (let i = 0; i < n; i += 1) pos[i] = next[i]!;

        const current = stressOf(pos);
        yield frame(
            pos,
            `Iteration ${iteration}: SMACOF update applied to every vertex.`,
            4,
            current,
            iteration,
            new Map(labels.map((_, i) => [i, "visited" as EntityState])),
        );
        step += 1;
        yield frame(
            pos,
            `Iteration ${iteration}: stress ${current.toFixed(4)} (was ${previous.toFixed(4)}).`,
            5,
            current,
            iteration,
        );
        step += 1;

        const improvement = previous - current;
        previous = current;
        if (improvement < 1e-9) {
            yield frame(
                pos,
                `Stress improvement below tolerance after ${iteration} iteration(s); stop.`,
                6,
                current,
                iteration,
            );
            step += 1;
            break;
        }
        if (k === maxIterations - 1) {
            yield frame(pos, `Reached the iteration limit; stop.`, 6, current, iteration);
            step += 1;
        }
    }

    for (const edge of edges) edge.state = "path";
    yield frame(
        pos,
        `Done: final stress ${previous.toFixed(4)} after ${iteration} iteration(s).`,
        7,
        previous,
        iteration,
        new Map(labels.map((_, i) => [i, "sorted" as EntityState])),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "We want a drawing where nearby vertices in the graph also look nearby on the page. Measure the mismatch by stress: for every pair, the squared difference between the drawn distance and the graph distance, weighted so short distances matter more. Moving one vertex while holding the others fixed turns stress into a quadratic, and its minimizer is just a weighted average of where each other vertex wants it. Sweeping over all vertices and repeating drives the drawing downhill.",
        invariants: [
            "The stress is nonnegative and decreases or stays equal at every iteration.",
            "Every update is the exact minimizer of the majorizing quadratic.",
            "Ideal lengths and weights are symmetric in their two endpoints.",
        ],
        correctness:
            "The SMACOF majorizer is a convex quadratic that touches the stress at the current configuration and lies above it everywhere. Minimizing it exactly can only lower the stress, which proves monotone descent. The stationary points of that iteration are configurations where every vertex equals its weighted target, exactly the first-order optimality conditions of stress, so the iteration converges to a local minimum.",
        complexityRationale:
            "BFS from every vertex costs O(V(V+E)). Each iteration updates V vertices against V-1 others for O(V^2), and there are at most k iterations. Distances and weights are dense V×V tables, so space is O(V^2).",
        uses: [
            "Producing readable drawings of small and medium graphs",
            "Comparing graph structure through distance-preserving embeddings",
            "Initializing force-directed and spectral layouts",
        ],
        references: [
            "Kruskal, Multidimensional Scaling by Optimizing Goodness of Fit to a Nonmetric Hypothesis, 1964",
            "Gansner, Koren, and North, Graph Drawing by Stress Majorization, 2004",
        ],
        workedExample:
            "For the path A–B–C with ideal length 60, the distances are 1, 1, 2, so the ideals are 60, 60, 120. Placing A, B, C on a line at 0, 60, 120 already gives zero stress. Starting from a triangle, the update pulls A and C apart toward distance 120 and keeps B midway, lowering the stress each round.",
    },
    id: "stress-majorization-layout",
    name: "Stress Majorization Layout",
    category: "graph",
    complexity: { time: "O(V·(V + E) + k·V^2)", space: "O(V^2)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["B", "C"] },
        idealLength: 60,
        iterations: 6,
    },
    visualType: "point",
    run,
    pseudocode: [
        "compute all-pairs shortest-path distances d(i,j)",
        "set ideal length L(i,j) ← L0·d(i,j) and weight w(i,j) ← 1/L(i,j)^2",
        "place the vertices on a circle as the initial layout",
        "for each iteration, move every vertex toward its weighted target",
        "x(i) ← Σ w(i,j)(x(j) + L(i,j)(x(i)−x(j))/‖x(i)−x(j)‖) / Σ w(i,j)",
        "stress ← Σ w(i,j)(‖x(i)−x(j)‖ − L(i,j))^2",
        "stop when the stress improvement is below tolerance",
        "done: drawing whose distances approximate graph distances",
    ],
};

export default module;
