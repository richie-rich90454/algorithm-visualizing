/**
 * simrank.ts – SimRank Structural Similarity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SimRank scores how similar two vertices are by the company they keep: two
 * vertices are similar when their neighbors are similar, recursively. A vertex
 * is perfectly similar to itself, and the score is damped by a factor c so that
 * longer-range agreement counts for less. The scores are the fixed point of
 *
 *   s(a, b) = c / (|N(a)| · |N(b)|) · Σ_{x ∈ N(a)} Σ_{y ∈ N(b)} s(x, y)
 *
 * for a ≠ b, with s(a, a) = 1. The module starts from the identity matrix and
 * applies the recurrence round by round until the largest change falls below a
 * tolerance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t · n · m^2) for t rounds
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two vertices of the pair being scored are YELLOW (comparing).
 *   - Vertices already touched this round are BLUE (visited).
 *   - The similarity matrix travels in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The matrix stays symmetric with a unit diagonal.
 *   - Every score lies in [0, 1] because it is a damped average of scores.
 *   - The iteration is monotone from below in the pairwise distances it
 *     captures, and converges geometrically at rate at most c.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            damping?: number;
            iterations?: number;
        } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };
    const damping = Math.max(0, Math.min(0.99, Number(task.damping ?? 0.8)));
    const maxIterations = Math.min(
        100,
        Math.max(1, Math.floor(Number(task.iterations ?? 40)) || 40),
    );
    const epsilon = 1e-9;

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[][] = Array.from({ length: n }, () => []);
    const seen = new Set<string>();
    const pairs: Array<[number, number]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of neighbors) {
            const iv = index.get(v);
            if (iv === undefined || iu === iv) {
                continue;
            }
            const k = iu < iv ? `${iu}-${iv}` : `${iv}-${iu}`;
            if (seen.has(k)) {
                continue;
            }
            seen.add(k);
            adj[iu]?.push(iv);
            adj[iv]?.push(iu);
            pairs.push([Math.min(iu, iv), Math.max(iu, iv)]);
        }
    }

    const nodes = makeGraphNodes(labels);
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${labels[u]}-${labels[v]}`,
        sourceId: `node-${labels[u]}`,
        targetId: `node-${labels[v]}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    let s: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    let pair: [number, number] | null = null;
    let round = 0;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[][]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => ({
            ...node,
            state:
                pair && (i === pair[0] || i === pair[1])
                    ? "comparing"
                    : round > 0
                      ? "visited"
                      : "unvisited",
        }));
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge, k) => {
                const p = pairs[k];
                const touching =
                    pair !== null &&
                    p !== undefined &&
                    ((p[0] === pair[0] && p[1] === pair[1]) ||
                        (p[0] === pair[1] && p[1] === pair[0]));
                return { ...edge, state: touching ? "comparing" : "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { round, ...extra },
        };
    };

    yield snap("SimRank – start from the identity matrix s(a,b) = [a = b].", 0, {
        matrix: s.map((row) => [...row]),
    });

    for (let t = 1; t <= maxIterations; t += 1) {
        round = t;
        yield snap(`Round ${t}: recompute every pair from the previous matrix.`, 1);
        const next: number[][] = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
        );
        let delta = 0;

        for (let a = 0; a < n; a += 1) {
            for (let b = a + 1; b < n; b += 1) {
                pair = [a, b];
                const na = adj[a] ?? [];
                const nb = adj[b] ?? [];
                if (t === 1) {
                    yield snap(`Score the pair ${labels[a]}–${labels[b]}.`, 2, {});
                }
                let sum = 0;
                for (const x of na) {
                    for (const y of nb) {
                        sum += s[x]?.[y] ?? 0;
                    }
                }
                if (t === 1) {
                    yield snap(
                        `Neighbor pairs of ${labels[a]} and ${labels[b]} sum to ${sum}.`,
                        3,
                        {
                            sum,
                        },
                    );
                }
                const value =
                    na.length > 0 && nb.length > 0 ? (damping * sum) / (na.length * nb.length) : 0;
                next[a]![b] = value;
                next[b]![a] = value;
                delta = Math.max(delta, Math.abs(value - (s[a]?.[b] ?? 0)));
                if (t === 1) {
                    yield snap(`Write s(${labels[a]}, ${labels[b]}) = ${value.toFixed(6)}.`, 4, {
                        pair: `${labels[a]}-${labels[b]}`,
                        value,
                    });
                }
            }
        }
        pair = null;
        s = next;
        yield snap(`Round ${t} complete; largest change ${delta.toExponential(2)}.`, 4, {
            delta,
            matrix: s.map((row) => [...row]),
        });
        if (delta < epsilon) {
            yield snap("Change below the tolerance – the scores have converged.", 4);
            break;
        }
        yield snap("Change still above the tolerance – repeat the round.", 4);
    }

    yield snap("Done – report the converged SimRank matrix.", 5, {
        matrix: s.map((row) => [...row]),
        iterations: round,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two pages are similar if they link to similar pages. SimRank turns that circular sentence into an equation: a pair's score is the average similarity of all neighbor pairs, scaled by a damping factor. Starting from 'only a vertex is similar to itself', repeated averaging spreads similarity along the graph.",
        invariants: [
            "The matrix is symmetric and its diagonal stays equal to 1.",
            "Every off-diagonal score is a damped average of scores from the previous round, so it stays in [0, 1].",
            "Isolated vertices keep zero similarity to everything except themselves.",
        ],
        correctness:
            "The update is exactly the SimRank recurrence applied to the previous iterate. Since the map is a contraction in the maximum norm with factor at most c < 1 (each new score is an average of old ones times c), it has a unique fixed point and the iteration converges to it from any starting matrix. The reported matrix is therefore the SimRank scores within the tolerance.",
        complexityRationale:
            "Each round touches every unordered pair and, for a pair, every pair of neighbors. With m edges the total neighbor work is O(n · m^2) per round in the worst case, and t rounds give O(t · n · m^2). The two n × n matrices dominate the space at O(n^2).",
        uses: [
            "Bibliographic and citation similarity",
            "Recommender systems and duplicate detection",
            "Social network role analysis",
            "Entity resolution in knowledge graphs",
        ],
        references: [
            "G. Jeh and J. Widom, SimRank: A Measure of Structural-Context Similarity, KDD 2002",
            "G. Jeh and J. Widom, Scaling Personalized Web Search, 2003",
        ],
        workedExample:
            "On a 4-cycle every vertex has two neighbors. Symmetry makes all adjacent pairs share one score x and all opposite pairs share one score y. The recurrence gives x = 0.8(1 + y)/2 and y = 0.8(1 + x)/2, whose solution is x = y = 2/3, matching the simulation.",
    },
    id: "simrank",
    name: "SimRank Similarity",
    category: "graph",
    complexity: { time: "O(t · n · m^2)", space: "O(n^2)" },
    defaultInput: {
        graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
        damping: 0.8,
        iterations: 40,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize s(a,a) ← 1 and s(a,b) ← 0 for a ≠ b",
        "repeat for at most t rounds",
        "  for every pair a ≠ b",
        "    sum ← Σ over neighbor pairs (x of a, y of b) of s(x,y)",
        "    s'(a,b) ← c · sum / (deg(a) · deg(b)), replace s by s' until the largest change is below the tolerance",
        "done: report the converged similarity matrix",
    ],
};

export default module;
