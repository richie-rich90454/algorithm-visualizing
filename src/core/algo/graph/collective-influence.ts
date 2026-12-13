/**
 * collective-influence.ts – Collective Influence Network Dismantling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Removing well-chosen vertices can shatter a network far faster than random
 * removal. Collective influence (CI) scores each vertex by how much removal
 * would weaken the network around it:
 *
 *   CI(v) = max(0, k(v) - 1) · Σ max(0, k(u) - 1) over u in Ball(v, ℓ)
 *
 * where k is the current degree and Ball(v, ℓ) is every remaining vertex within
 * distance ℓ of v. A high-degree vertex surrounded by other high-degree
 * vertices scores highest. The algorithm removes the maximum-score vertex,
 * recomputes the scores on the damaged graph, and repeats. This greedy
 * optimal-percolation strategy is the core of the collective influence
 * heuristic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R · V · (V + E)) for R removals
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being scored is YELLOW (comparing).
 *   - Vertices in its influence ball are BLUE (highlight).
 *   - The chosen maximum is PURPLE (pivot).
 *   - Removed vertices are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Scores are recomputed after every removal, so damage is accounted for.
 *   - The ℓ = 0 ball is just the vertex itself; larger ℓ sees further.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            n?: number;
            edges?: Array<[number, number]>;
            radius?: number;
            removals?: number;
        } | null) ?? {};
    const n = Math.max(2, Math.min(14, Math.floor(task.n ?? 10)));
    const radius = Math.max(0, Math.min(3, Math.floor(task.radius ?? 2)));
    const removals = Math.max(1, Math.min(n - 1, Math.floor(task.removals ?? 3)));
    const rawEdges = task.edges ?? [
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [6, 7],
        [7, 8],
        [8, 9],
        [5, 9],
        [4, 9],
    ];

    const adjacency: number[][] = Array.from({ length: n }, () => []);
    const seen = new Set<string>();
    for (const [u, v] of rawEdges) {
        if (
            !Number.isInteger(u) ||
            !Number.isInteger(v) ||
            u < 0 ||
            v < 0 ||
            u >= n ||
            v >= n ||
            u === v
        ) {
            continue;
        }
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }

    const ids = Array.from({ length: n }, (_, index) => String(index));
    const nodes = makeGraphNodes(ids);
    const visualEdges: VisualEdge[] = [...seen].map((key) => {
        const [u, v] = key.split("-").map(Number) as [number, number];
        return {
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle",
            directed: false,
        };
    });
    const remaining = new Set<number>(Array.from({ length: n }, (_, index) => index));
    const removalOrder: number[] = [];

    let step = 0;
    const degreeOf = (v: number): number =>
        (adjacency[v] ?? []).filter((u) => remaining.has(u)).length;
    const ballOf = (v: number): number[] => {
        const distance = new Map<number, number>([[v, 0]]);
        const queue = [v];
        while (queue.length > 0) {
            const u = queue.shift() as number;
            const d = distance.get(u) ?? 0;
            if (d === radius) {
                continue;
            }
            for (const w of adjacency[u] ?? []) {
                if (remaining.has(w) && !distance.has(w)) {
                    distance.set(w, d + 1);
                    queue.push(w);
                }
            }
        }
        return [...distance.keys()].sort((a, b) => a - b);
    };
    const influenceOf = (v: number, degrees: number[], ball: number[]): number => {
        const dv = Math.max(0, (degrees[v] ?? 0) - 1);
        let sum = 0;
        for (const u of ball) {
            sum += Math.max(0, (degrees[u] ?? 0) - 1);
        }
        return dv * sum;
    };

    const snapshot = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        meta: Record<string, number | number[] | string>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: states.get(Number(node.label)) ?? "unvisited",
        })),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { round: removalOrder.length, removed: [...removalOrder], ...meta },
    });

    yield snapshot(
        `Read ${n} vertices and ${seen.size} edges; the radius is ${radius}.`,
        0,
        new Map(),
        { radius },
    );
    step += 1;

    for (let round = 1; round <= removals && remaining.size > 0; round += 1) {
        const degrees = Array.from({ length: n }, (_, index) =>
            remaining.has(index) ? degreeOf(index) : 0,
        );
        const degreeStates = new Map<number, EntityState>();
        for (const v of remaining) {
            degreeStates.set(v, "visited");
        }
        yield snapshot(
            `Round ${round}: current degrees are ${[...remaining]
                .map((v) => `${v}:${degrees[v]}`)
                .join(", ")}.`,
            1,
            degreeStates,
            { degrees: [...remaining].map((v) => degrees[v] as number) },
        );
        step += 1;

        const scores = new Map<number, number>();
        for (const v of remaining) {
            const ballStates = new Map<number, EntityState>();
            for (const u of remaining) {
                ballStates.set(u, "unvisited");
            }
            const ball = ballOf(v);
            for (const u of ball) {
                ballStates.set(u, "highlight");
            }
            ballStates.set(v, "comparing");
            yield snapshot(
                `Influence ball of ${v} within distance ${radius}: {${ball.join(", ")}}.`,
                2,
                ballStates,
                { vertex: v, ball },
            );
            step += 1;

            const score = influenceOf(v, degrees, ball);
            scores.set(v, score);
            yield snapshot(
                `Collective influence of ${v} is ${score}.`,
                3,
                ballStates,
                { vertex: v, score },
            );
            step += 1;
        }

        let best = -1;
        let bestScore = -1;
        for (const [v, score] of scores) {
            if (score > bestScore || (score === bestScore && (best === -1 || v < best))) {
                best = v;
                bestScore = score;
            }
        }

        remaining.delete(best);
        removalOrder.push(best);
        const removedStates = new Map<number, EntityState>();
        for (const v of remaining) {
            removedStates.set(v, "unvisited");
        }
        for (const v of removalOrder) {
            removedStates.set(v, "error");
        }
        removedStates.set(best, "pivot");
        yield snapshot(
            `Remove ${best}, the vertex with the largest influence ${bestScore}.`,
            4,
            removedStates,
            { removedVertex: best, maxScore: bestScore },
        );
        step += 1;

        if (round < removals && remaining.size > 0) {
            yield snapshot(
                `Recompute degrees and influence on the remaining ${remaining.size} vertices.`,
                5,
                removedStates,
                {},
            );
            step += 1;
        }
    }

    yield snapshot(
        `Removal order: ${removalOrder.join(", ")}. The remaining graph is no longer scored.`,
        6,
        new Map<number, EntityState>(removalOrder.map((v) => [v, "error"])),
        { order: [...removalOrder] },
    );
}

const module: AlgorithmModule = {
    id: "collective-influence",
    name: "Collective Influence Dismantling",
    category: "graph",
    complexity: { time: "O(R V (V + E))", space: "O(V + E)" },
    defaultInput: {
        n: 10,
        edges: [
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 5],
            [5, 6],
            [6, 7],
            [7, 8],
            [8, 9],
            [5, 9],
            [4, 9],
        ],
        radius: 2,
        removals: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the influence radius ℓ",
        "compute the degree of every remaining vertex",
        "for each vertex, collect its ℓ-ball and sum the degrees minus one",
        "multiply by degree minus one to obtain the collective influence",
        "remove the vertex with the maximum influence",
        "repeat on the damaged graph until the requested removals are done",
        "return the removal order",
    ],
    education: {
        intuition:
            "A vertex is damaging not only when it has many neighbors, but when those neighbors are themselves well connected. Collective influence looks a fixed distance outward, multiplying the vertex's own connectivity by the connectivity of its whole ball. Removing the best-scoring vertex and rescoring makes the process adaptive: it keeps attacking the part of the network that still carries the most structure.",
        invariants: [
            "Degrees are always measured only on the remaining graph.",
            "The influence ball of v contains exactly the remaining vertices at distance at most ℓ from v.",
            "A removed vertex never contributes to a later degree or score.",
        ],
        correctness:
            "Each round computes the defined score for every remaining vertex directly from the current graph, then removes a vertex attaining the maximum. Hence the recorded removal order is exactly the greedy output of the collective influence heuristic, and every score shown corresponds to the graph at that moment.",
        complexityRationale:
            "One round performs a ball exploration from every remaining vertex, each costing O(V + E), so a round costs O(V (V + E)). Over R removals the total is O(R V (V + E)). The adjacency list, the remaining set, and the score tables use O(V + E) space.",
        uses: [
            "Network dismantling and targeted immunization studies",
            "Understanding the fragility of scale-free networks",
            "Comparing heuristic attack strategies against random failure",
        ],
        references: [
            "Morone and Makse, Influence Maximization in Complex Networks Through Optimal Percolation, Nature 524 (2015)",
            "Morone, Min, Bo, Mari, Makse, Collective Influence Algorithm to Find Influencers via Optimal Percolation in Complex Networks, Scientific Reports 6 (2016)",
        ],
        workedExample:
            "On a path 0-1-2-3-4 with ℓ = 1, vertex 2 has degree 2 and ball {1,2,3}, so its score is (2-1)·((2-1)+(2-1)+(2-1)) = 3. An endpoint has degree 1 and score 0. Removing 2 splits the path into two small pieces, exactly the kind of damage the score is designed to reward.",
    },
};

export default module;
