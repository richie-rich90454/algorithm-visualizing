/**
 * sphere-decoding.ts - Sphere Decoding for Maximum-Likelihood Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a channel matrix H, a received vector y, and a symbol constellation,
 * the maximum-likelihood detector wants the symbol vector s minimizing
 *
 *   || y - H s ||²
 *
 * Brute force tries every s. Sphere decoding factors H = Q R with Q orthogonal
 * and R upper triangular, so the objective becomes || y' - R s ||² with
 * y' = Q^T y. Because R is triangular, the term for row k depends only on
 * s[k..n-1]. A depth-first search from the last symbol down to the first can
 * therefore compare a partial sum against the best full distance found so far
 * and abandon a whole prefix as soon as it is already worse. The initial
 * radius bounds the first search.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³) for the QR step plus the visited nodes, worst case O(n · |S|^n)
 *   Space: O(n³) for R and Q plus O(n) per open branch
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per partial symbol vector, an edge from each prefix to its child.
 *   - The node under study is YELLOW (comparing).
 *   - Pruned branches are RED (error); the best complete candidate is GREEN.
 *   - Visited nodes are BLUE (visited); meta carries R, y', the best vector,
 *     and the best distance.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    H: number[][];
    y: number[];
    constellation: number[];
    radius: number;
}

const DEFAULT_TASK: Task = {
    H: [
        [1, 0.5, 0.2],
        [0.3, 1, 0.4],
        [0.1, 0.2, 1],
    ],
    y: [1.1, 0.7, 0.9],
    constellation: [-1, 1],
    radius: 6,
};

function normalizeMatrix(value: unknown, n: number): number[][] {
    if (!Array.isArray(value)) return DEFAULT_TASK.H.map((row) => [...row]);
    const rows = value
        .filter((row): row is number[] => Array.isArray(row))
        .map((row) =>
            Array.from({ length: n }, (_entry, c) => {
                const number = Number(row[c]);
                return Number.isFinite(number) ? number : 0;
            }),
        )
        .slice(0, n);
    while (rows.length < n) rows.push(new Array<number>(n).fill(0));
    return rows;
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const H = normalizeMatrix(task.H, 3);
    const y = Array.isArray(task.y)
        ? Array.from({ length: 3 }, (_entry, i) => {
              const number = Number(task.y?.[i]);
              return Number.isFinite(number) ? number : 0;
          })
        : [...DEFAULT_TASK.y];
    const raw = Array.isArray(task.constellation)
        ? task.constellation.map(Number).filter((value) => Number.isFinite(value)).slice(0, 4)
        : [...DEFAULT_TASK.constellation];
    const constellation = raw.length > 0 ? [...new Set(raw)].sort((a, b) => a - b) : [...DEFAULT_TASK.constellation];
    const radius = Number.isFinite(task.radius) ? Math.max(0, Number(task.radius)) : DEFAULT_TASK.radius;
    return { H, y, constellation, radius };
}

interface TreeNode {
    id: string;
    level: number;
    suffix: number[];
    partial: number;
    status: "active" | "pruned" | "best" | "visited";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { H, y, constellation, radius } = normalize(input);
    const n = H.length;

    const Q: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const R: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let j = 0; j < n; j += 1) {
        const vector = Array.from({ length: n }, (_entry, i) => H[i]?.[j] ?? 0);
        for (let i = 0; i < j; i += 1) {
            R[i]![j] = vector.reduce((sum, value, k) => sum + value * (Q[k]?.[i] ?? 0), 0);
            for (let k = 0; k < n; k += 1) vector[k] = (vector[k] ?? 0) - (R[i]![j] as number) * (Q[k]?.[i] ?? 0);
        }
        R[j]![j] = Math.hypot(...vector);
        for (let k = 0; k < n; k += 1) Q[k]![j] = (vector[k] ?? 0) / (R[j]![j] || 1);
    }
    const yPrime = Array.from({ length: n }, (_entry, k) =>
        y.reduce((sum, value, i) => sum + value * (Q[i]?.[k] ?? 0), 0),
    );

    const nodes: TreeNode[] = [];
    const edges: VisualEdge[] = [];
    let best: number[] | null = null;
    let bestDistance = Infinity;
    let visited = 0;
    let pruned = 0;
    let activeId: string | null = null;
    let step = 0;

    const nodeId = (level: number, suffix: number[]): string => `n${level}:${suffix.join(",")}`;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => {
            let state: EntityState = "visited";
            if (node.id === activeId) state = "comparing";
            else if (node.status === "pruned") state = "error";
            else if (node.status === "best") state = "sorted";
            return {
                id: node.id,
                type: "node",
                label: node.suffix.length > 0 ? node.suffix.join(",") : "root",
                value: node.partial,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { level: node.level, partial: Number(node.partial.toFixed(6)), status: node.status },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                n,
                radius,
                Q: Q.map((row) => row.map((value) => Number(value.toFixed(6)))),
                R: R.map((row) => row.map((value) => Number(value.toFixed(6)))),
                yPrime: yPrime.map((value) => Number(value.toFixed(6))),
                best: best ? [...best] : null,
                bestDistance: best ? Number(bestDistance.toFixed(6)) : null,
                visited,
                pruned,
                nodes: nodes.length,
                ...extra,
            },
        };
    };

    yield frame(
        `Read H (${n}x${n}), y = [${y.join(", ")}], constellation {${constellation.join(", ")}}, radius ${radius}.`,
        0,
    );
    yield frame(`QR gives y' = [${yPrime.map((value) => value.toFixed(3)).join(", ")}] and R upper triangular.`, 1);

    interface StackEntry {
        level: number;
        suffix: number[];
        parentId: string | null;
    }
    const stack: StackEntry[] = [{ level: n - 1, suffix: [], parentId: null }];
    yield frame(`Push the empty suffix at level ${n - 1}.`, 2);

    while (stack.length > 0) {
        yield frame(`Stack has ${stack.length} partial suffix(es); continue the depth-first search.`, 3, {
            stackSize: stack.length,
        });
        const entry = stack.pop() as StackEntry;
        const parentId = entry.parentId;
        for (let index = constellation.length - 1; index >= 0; index -= 1) {
            const symbol = constellation[index] as number;
            const suffix = [symbol, ...entry.suffix];
            let partial = 0;
            for (let k = entry.level; k < n; k += 1) {
                let projection = yPrime[k] ?? 0;
                for (let j = k; j < n; j += 1) {
                    const chosen = j === entry.level ? symbol : (entry.suffix[j - entry.level - 1] as number);
                    projection -= (R[k]?.[j] ?? 0) * chosen;
                }
                partial += projection * projection;
            }
            const id = nodeId(entry.level, suffix);
            const node: TreeNode = { id, level: entry.level, suffix, partial, status: "active" };
            nodes.push(node);
            if (parentId) {
                edges.push({
                    id: `e-${parentId}-${id}`,
                    sourceId: parentId,
                    targetId: id,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
            activeId = id;
            visited += 1;
            yield frame(
                `Level ${entry.level}: choose s = ${symbol}; partial distance ${partial.toFixed(4)}.`,
                4,
                { level: entry.level, symbol, partial: Number(partial.toFixed(6)) },
            );

            const bound = Math.min(bestDistance, radius * radius);
            if (partial >= bound) {
                node.status = "pruned";
                pruned += 1;
                activeId = null;
                yield frame(
                    `Partial ${partial.toFixed(4)} is not below the bound ${bound.toFixed(4)}; prune this branch.`,
                    5,
                    { pruned: true, bound: Number(bound.toFixed(6)) },
                );
                continue;
            }
            yield frame(`Partial ${partial.toFixed(4)} is below the bound ${bound.toFixed(4)}; keep it.`, 5, {
                pruned: false,
            });

            if (entry.level > 0) {
                stack.push({ level: entry.level - 1, suffix, parentId: id });
                node.status = "visited";
                activeId = null;
                yield frame(`Push the suffix [${suffix.join(", ")}] at level ${entry.level - 1}.`, 6, {
                    stackSize: stack.length,
                });
            } else {
                if (partial < bestDistance) {
                    for (const other of nodes) if (other.status === "best") other.status = "visited";
                    bestDistance = partial;
                    best = suffix;
                    node.status = "best";
                    yield frame(
                        `Full candidate [${suffix.join(", ")}] has distance ${partial.toFixed(4)}; it is the new best.`,
                        7,
                        { bestDistance: Number(partial.toFixed(6)), improved: true },
                    );
                } else {
                    node.status = "visited";
                    yield frame(
                        `Full candidate [${suffix.join(", ")}] has distance ${partial.toFixed(4)}; the best stays ${bestDistance.toFixed(4)}.`,
                        7,
                        { improved: false },
                    );
                }
                activeId = null;
            }
        }
    }

    yield frame(
        best
            ? `Done: nearest point [${best.join(", ")}] at distance ${bestDistance.toFixed(4)} after ${visited} visit(s) and ${pruned} prune(s).`
            : `Done: no candidate lies within radius ${radius}; ${visited} visit(s) and ${pruned} prune(s).`,
        8,
        { visited, pruned },
    );
}

const module: AlgorithmModule = {
    id: "sphere-decoding",
    name: "Sphere Decoding",
    category: "information-theory",
    complexity: { time: "O(n³) QR + visited nodes", space: "O(n³ + n)" },
    defaultInput: {
        H: DEFAULT_TASK.H.map((row) => [...row]),
        y: [...DEFAULT_TASK.y],
        constellation: [...DEFAULT_TASK.constellation],
        radius: DEFAULT_TASK.radius,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read H, y, the constellation, and the initial radius",
        "compute the QR decomposition H = Q R and y' = Q^T y",
        "push the empty suffix at level n - 1 with distance 0",
        "while the stack is not empty",
        "  pop a partial suffix and compute its partial distance",
        "  if the distance is at least min(best, radius), prune the branch",
        "  if the level is above zero, extend with every symbol and push",
        "  otherwise keep the full candidate if it beats the best",
        "done: report the closest lattice point and its distance",
    ],
    education: {
        intuition:
            "Maximum-likelihood detection is a nearest-neighbor search in a skewed lattice. Testing every symbol vector is exponential, but the triangular factor means the last symbol's contribution can be judged before the earlier ones are chosen. If a partial choice is already worse than the best complete solution, no completion can rescue it, so the whole subtree is discarded. A good initial radius and an early good candidate make the search shrink fast.",
        invariants: [
            "Each node stores the exact partial sum of squared residuals for its chosen suffix.",
            "A pruned node has a partial distance at least the current bound, so no descendant can improve on it.",
            "The best distance never increases during the search.",
            "Every leaf that survives the bound is a complete symbol vector.",
        ],
        correctness:
            "Since Q is orthogonal, ||y - H s|| = ||Q^T y - R s||, and the k-th row of R s depends only on s[k..n-1]. The partial distance at a node is exactly the sum of the first terms of that expression for its suffix, which is a lower bound on the distance of every completion because the remaining terms are squares. Pruning a node whose bound is already met therefore removes only non-optimal completions, and the search still examines an optimal leaf. Keeping the minimum over the surviving leaves gives the maximum-likelihood symbol vector.",
        complexityRationale:
            "The QR step touches an n×n matrix in O(n³) arithmetic. The search visits one node per partial suffix actually explored; its worst case is the whole tree of |S|^n leaves, but pruning usually keeps only a small fraction. Each node costs O(n²) to score, and the stack holds at most n suffixes.",
        uses: [
            "Maximum-likelihood MIMO detection in wireless receivers",
            "Closest-vector problems in lattices and integer least squares",
            "GPS ambiguity resolution",
            "Lattice-based cryptanalysis and signal processing",
        ],
        references: [
            "E. Viterbo and J. Boutros, A universal lattice code decoder for fading channels, IEEE Transactions on Information Theory 45 (1999)",
            "B. Hassibi and H. Vikalo, On the sphere-decoding algorithm I: expected complexity, IEEE Transactions on Signal Processing 53 (2005)",
            "M. Pohst, On the computation of lattice vectors of minimal length, successive minima and reduced bases, ACM SIGSAM Bulletin (1981)",
        ],
        workedExample:
            "With BPSK symbols in {-1, 1} and n = 3 there are only 8 candidates. Suppose the first leaf found is [1, 1, 1] at distance 1.4. When a branch fixing the last symbol to -1 already costs 2.0, it exceeds 1.4 and is pruned without ever choosing the first two symbols. The search ends at the same answer as trying all 8 vectors, having visited far fewer nodes.",
    },
};

export default module;
