/**
 * alpha-expansion-graph-cut.ts – Alpha-Expansion for Multi-Label Energies
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Minimizes a Potts energy over many labels with a sequence of binary moves.
 * For a chosen label α, every pixel makes one binary decision: keep its label
 * or switch to α. Unary costs become source/sink arcs, and each neighbor pair
 * contributes a cut edge (same old label) or an auxiliary node (different old
 * labels). One s-t min cut then gives the best α-move exactly. Labels are
 * expanded in turn until no move lowers the energy.
 *
 * The energy is
 *
 *   E(L) = Σ_p unary[p][L_p] + λ · #{neighbor pairs with L_p ≠ L_q}.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L · P · E_maxflow) – one min cut per label per pass
 *   Space: O(P + E) for the binary graph of one move
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each pixel is a CELL labeled by its current label.
 *   - Label colors cycle through the palette.
 *   - A rejected move keeps every cell unchanged; an accepted one repaints.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Each α-move is solved optimally by one min cut.
 *   - The energy decreases monotonically and the process terminates.
 *   - For metric smoothness it is a strong approximation, not always global.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

interface Arc {
    to: number;
    cap: number;
    rev: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rows?: number;
            cols?: number;
            labels?: number;
            unary?: number[][][];
            lambda?: number;
        } | null) ?? {};
    const rows = Math.max(1, Math.min(6, Math.floor(task.rows ?? 3)));
    const cols = Math.max(1, Math.min(6, Math.floor(task.cols ?? 3)));
    const labelCount = Math.max(2, Math.min(5, Math.floor(task.labels ?? 3)));
    const lambda = Math.max(0, Math.floor(task.lambda ?? 1));
    const truth = [
        [0, 0, 1],
        [0, 1, 1],
        [2, 1, 1],
    ];
    const unary: number[][][] =
        task.unary ??
        Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) =>
                Array.from({ length: labelCount }, (_, l) =>
                    l === (truth[r]?.[c] ?? 0) ? 0 : 2,
                ),
            ),
        );
    const cost = (r: number, c: number, l: number): number =>
        unary[r]?.[c]?.[l] ?? (l < labelCount ? 2 : 0);

    const n = rows * cols;
    const at = (r: number, c: number): number => r * cols + c;
    const neighbors: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (c + 1 < cols) neighbors.push([at(r, c), at(r, c + 1)]);
            if (r + 1 < rows) neighbors.push([at(r, c), at(r + 1, c)]);
        }
    }

    let labels = new Array<number>(n).fill(0);
    const energyOf = (L: number[]): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) {
            total += cost(Math.floor(i / cols), i % cols, L[i] as number);
        }
        for (const [i, j] of neighbors) {
            if (L[i] !== L[j]) total += lambda;
        }
        return total;
    };

    let step = 0;
    const palette: EntityState[] = [
        "sorted",
        "comparing",
        "highlight",
        "pivot",
        "active",
        "visited",
    ];
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: labels.map((label, i) => ({
            id: `cell-${i}`,
            type: "cell" as const,
            label: String(label),
            value: label,
            state: palette[label % palette.length] as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(i / cols), col: i % cols, label },
        })),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid" as const,
        meta: { energy: energyOf(labels), labels: labels.join(""), ...meta },
    });

    let energy = energyOf(labels);
    yield snap(
        `Alpha-expansion: start from the all-zero labeling with energy ${energy}.`,
        0,
        { moves: 0, pass: 0 },
    );
    step += 1;

    let moves = 0;
    let pass = 0;
    for (;;) {
        pass += 1;
        let improvedThisPass = false;
        for (let alpha = 0; alpha < labelCount; alpha += 1) {
            yield snap(`Expanding label α = ${alpha}.`, 1, { moves, pass, alpha });
            step += 1;

            const source = n;
            const sink = n + 1;
            const arcs: Arc[][] = [];
            const ensure = (count: number): void => {
                while (arcs.length < count) arcs.push([]);
            };
            ensure(n + 2);
            const addArc = (u: number, v: number, cap: number): void => {
                ensure(Math.max(u, v) + 1);
                const forward: Arc = { to: v, cap, rev: (arcs[v] as Arc[]).length };
                const backward: Arc = { to: u, cap: 0, rev: (arcs[u] as Arc[]).length };
                (arcs[u] as Arc[]).push(forward);
                (arcs[v] as Arc[]).push(backward);
            };
            const INF = 1e9;

            yield snap(`Binary choice for each pixel: keep its label or switch to ${alpha}.`, 2, {
                moves,
                pass,
                alpha,
            });
            step += 1;

            let offset = 0;
            for (let i = 0; i < n; i += 1) {
                const old = labels[i] as number;
                if (old === alpha) {
                    addArc(i, sink, INF);
                    continue;
                }
                const e0 = cost(Math.floor(i / cols), i % cols, old);
                const e1 = cost(Math.floor(i / cols), i % cols, alpha);
                offset += Math.min(e0, e1);
                if (e0 > e1) addArc(source, i, e0 - e1);
                else if (e1 > e0) addArc(i, sink, e1 - e0);
            }
            yield snap(`Unary terms became source/sink arcs (offset ${offset}).`, 3, {
                moves,
                pass,
                alpha,
            });
            step += 1;

            for (const [i, j] of neighbors) {
                const a = labels[i] as number;
                const b = labels[j] as number;
                if (a === b) {
                    addArc(i, j, lambda);
                    addArc(j, i, lambda);
                } else if (a === alpha) {
                    addArc(source, j, lambda);
                } else if (b === alpha) {
                    addArc(source, i, lambda);
                } else {
                    const aux = arcs.length;
                    ensure(aux + 1);
                    addArc(aux, i, lambda);
                    addArc(aux, j, lambda);
                    addArc(source, aux, lambda);
                }
            }
            yield snap(`Pairwise Potts terms added as cut edges and auxiliary nodes.`, 4, {
                moves,
                pass,
                alpha,
            });
            step += 1;

            // Dinic max flow on the binary graph.
            const nodeCount = arcs.length;
            const level = new Array<number>(nodeCount).fill(-1);
            const iter = new Array<number>(nodeCount).fill(0);
            const bfs = (): boolean => {
                level.fill(-1);
                level[source] = 0;
                const queue = [source];
                for (let head = 0; head < queue.length; head += 1) {
                    const u = queue[head] as number;
                    for (const arc of arcs[u] as Arc[]) {
                        if (arc.cap > 0 && (level[arc.to] as number) < 0) {
                            level[arc.to] = (level[u] as number) + 1;
                            queue.push(arc.to);
                        }
                    }
                }
                return (level[sink] as number) >= 0;
            };
            const dfs = (u: number, pushed: number): number => {
                if (u === sink) return pushed;
                const list = arcs[u] as Arc[];
                for (; (iter[u] as number) < list.length; ) {
                    const arc = list[iter[u] as number] as Arc;
                    const nextLevel = level[arc.to] as number;
                    if (arc.cap > 0 && nextLevel === (level[u] as number) + 1) {
                        const flow = dfs(arc.to, Math.min(pushed, arc.cap));
                        if (flow > 0) {
                            arc.cap -= flow;
                            (arcs[arc.to] as Arc[])[arc.rev]!.cap += flow;
                            return flow;
                        }
                    }
                    iter[u] = (iter[u] as number) + 1;
                }
                return 0;
            };
            let flow = 0;
            while (bfs()) {
                iter.fill(0);
                for (;;) {
                    const pushed = dfs(source, INF);
                    if (pushed === 0) break;
                    flow += pushed;
                }
            }

            const reachable = new Set<number>();
            const stack = [source];
            while (stack.length > 0) {
                const u = stack.pop() as number;
                if (reachable.has(u)) continue;
                reachable.add(u);
                for (const arc of arcs[u] as Arc[]) {
                    if (arc.cap > 0 && !reachable.has(arc.to)) stack.push(arc.to);
                }
            }
            const candidate = labels.map((old, i) =>
                reachable.has(i) && old !== alpha ? alpha : old,
            );
            const candidateEnergy = energyOf(candidate);

            yield snap(
                `Min cut ${flow} (offset ${offset}) suggests energy ${candidateEnergy}.`,
                5,
                { moves, pass, alpha, cut: flow, candidate: candidateEnergy },
            );
            step += 1;

            if (candidateEnergy < energy) {
                labels = candidate;
                energy = candidateEnergy;
                moves += 1;
                improvedThisPass = true;
                yield snap(`α = ${alpha} accepted: energy is now ${energy}.`, 6, {
                    moves,
                    pass,
                    alpha,
                });
            } else {
                yield snap(`α = ${alpha} rejected: energy stays ${energy}.`, 6, {
                    moves,
                    pass,
                    alpha,
                });
            }
            step += 1;
        }

        yield snap(
            improvedThisPass
                ? `Pass ${pass} improved; expanding again.`
                : `No α-move improves the energy after pass ${pass}; stopping.`,
            7,
            { moves, pass },
        );
        step += 1;
        if (!improvedThisPass) break;
    }

    yield snap(
        `Done: labeling ${labels.join("")} with energy ${energy} after ${moves} accepted move(s).`,
        8,
        { moves, pass, best: energy },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of re-labeling all pixels at once, allow one label α to grow: each pixel either keeps its label or becomes α. That binary decision has a Potts cost that is submodular, so a single s-t min cut finds the best α-move exactly. Cycling through labels lowers the energy until no move helps.",
        invariants: [
            "The labeling energy never increases from one accepted move to the next.",
            "The min cut solves the α-move optimally for the current labeling.",
            "Pixels already labeled α are pinned and cannot move in that expansion.",
        ],
        correctness:
            "For a fixed α, the binary energy is submodular and is represented exactly by the constructed graph: unary terms become terminal arcs, same-label neighbors become cut edges, and different-label neighbors become auxiliary nodes. The min cut therefore gives the optimal α-move. Accepting only strict improvements makes the energy sequence strictly decreasing and, since the labelings are finite, the loop terminates at a labeling where every α-move is non-improving.",
        complexityRationale:
            "Each move solves one max-flow instance with O(P) nodes and O(P) arcs, and there are L labels per pass with at most L·P accepted moves overall. That gives O(L · P · E_maxflow) time and O(P + E) space for one binary graph.",
        uses: [
            "Multi-label image segmentation and stereo depth",
            "Denoising with Potts priors",
            "Energy minimization in computer vision and MRF models",
        ],
        references: [
            "Boykov, Veksler, and Zabih, Fast Approximate Energy Minimization via Graph Cuts (2001)",
            "Kolmogorov and Zabih, What Energy Functions Can Be Minimized via Graph Cuts? (2004)",
        ],
        workedExample:
            "On the 3×3 default grid the all-zero labeling pays 12 in unary costs. Expanding label 1 fixes the five pixels whose true label is 1, and expanding label 2 fixes the corner pixel, while the smoothness penalty discourages stray labels. Each accepted move lowers the energy until no single expansion helps.",
    },
    id: "alpha-expansion-graph-cut",
    name: "Alpha-Expansion Graph Cut",
    category: "flow",
    complexity: { time: "O(L·P·E_maxflow)", space: "O(P + E)" },
    defaultInput: {
        rows: 3,
        cols: 3,
        labels: 3,
        lambda: 1,
        unary: [
            [
                [0, 2, 2],
                [0, 2, 2],
                [2, 0, 2],
            ],
            [
                [0, 2, 2],
                [2, 0, 2],
                [2, 0, 2],
            ],
            [
                [2, 2, 0],
                [2, 0, 2],
                [2, 0, 2],
            ],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from an initial labeling L",
        "for each label α in turn",
        "build a binary graph: keep L(p) or set p to α",
        "unary costs become source and sink edges",
        "each neighbor pair adds a cut edge or an auxiliary node",
        "compute the minimum s-t cut",
        "if the α-move lowers the energy, apply it to the source side",
        "repeat until no α-move improves",
        "done: report the labeling and its energy",
    ],
};

export default module;
