/**
 * eternal-domination.ts – Eternal Domination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Eternal domination models a defender who places k guards on vertices of a
 * graph while an attacker picks one vertex per turn. After each attack the
 * guards may each move to an adjacent vertex or stay, and at least one guard
 * must finish on the attacked vertex. The eternal domination number is the
 * smallest k for which the defender can survive forever.
 *
 * The game is solved as a greatest fixpoint. Start with every placement of k
 * guards marked winning, then repeatedly discard a placement if some attack
 * has no response that lands in a still-winning placement. What survives is
 * exactly the set of placements from which the defender can play forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sum_k C(V+k-1, k) * Delta^k * V) over the tested guard counts
 *   Space: O(C(V+k-1, k) * Delta^k) for the placement graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Guards in a winning placement are PURPLE (pivot).
 *   - The attacked vertex flashes RED (error) while it is considered.
 *   - Placements pruned by the fixpoint fade to GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - More guards never hurt, so the first successful k is the minimum.
 *   - A placement is winning only if every attack has a winning answer, which
 *     makes the surviving set a closed strategy.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "E"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "A"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const undirected: Record<string, string[]> = {};
    for (const [u, neighborsOfU] of Object.entries(adjacency)) {
        for (const w of neighborsOfU) {
            (undirected[u] ??= []).push(w);
            (undirected[w] ??= []).push(u);
        }
    }
    const edges = makeGraphEdges(undirected);
    const byId = new Map(nodes.map((v) => [v.id, v]));

    const indexOf = new Map<string, number>(vertices.map((v, i) => [v, i]));
    const neighbors: number[][] = vertices.map((v) =>
        [...new Set(undirected[v] ?? [])]
            .map((w) => indexOf.get(w))
            .filter((x): x is number => x !== undefined)
            .sort((a, b) => a - b),
    );

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((v) => ({ ...v })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta: { guards: 0, winning: 0, ...extra },
    });

    const setN = (v: string, s: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = s;
    };
    const reset = (): void => {
        for (const v of vertices) setN(v, "unvisited");
    };

    reset();
    let answer = 0;
    let witness: number[] = [];

    if (n > 10) {
        yield snap(
            `Input has ${n} vertices; the exact eternal-domination fixpoint is capped at 10, so the number is undecided.`,
            0,
            { guards: "undecided", capped: true },
        );
        return;
    }

    for (let k = 1; k <= n && answer === 0; k += 1) {
        reset();
        yield snap(`Try k = ${k} guard(s).`, 0, { guards: k });
        step += 1;

        const configs: number[][] = [];
        const build = (prefix: number[], last: number): void => {
            if (prefix.length === k) {
                configs.push([...prefix]);
                return;
            }
            for (let v = last; v < n; v += 1) {
                prefix.push(v);
                build(prefix, v);
                prefix.pop();
            }
        };
        build([], 0);
        const keyOf = (c: number[]): string => c.join(",");
        yield snap(`Enumerated ${configs.length} placement(s) of ${k} guards.`, 1, {
            guards: k,
            placements: configs.length,
        });
        step += 1;

        yield snap(`The attacker may target any of the ${n} vertices.`, 2, { guards: k });
        step += 1;
        yield snap("For each target, the defender needs a move that lands a guard on it.", 3, {
            guards: k,
        });
        step += 1;

        const moves: number[][] = vertices.map((_, v) =>
            [v, ...neighbors[v]].sort((a, b) => a - b),
        );
        const transitions = new Map<string, number[][]>();
        for (const c of configs) {
            const results: number[][] = [];
            const walk = (i: number, current: number[]): void => {
                if (i === c.length) {
                    results.push([...current].sort((a, b) => a - b));
                    return;
                }
                for (const m of moves[c[i] as number] ?? []) {
                    current.push(m);
                    walk(i + 1, current);
                    current.pop();
                }
            };
            walk(0, []);
            transitions.set(keyOf(c), results);
        }

        let winning = new Set<string>(configs.map(keyOf));
        yield snap("Start with every placement marked winning, then prune.", 4, {
            guards: k,
            winning: winning.size,
        });
        step += 1;

        let iteration = 0;
        let changed = true;
        while (changed) {
            changed = false;
            iteration += 1;
            const next = new Set<string>(winning);
            for (const key of [...winning].sort()) {
                let survives = true;
                for (let attack = 0; attack < n && survives; attack += 1) {
                    const hasAnswer = (transitions.get(key) ?? []).some(
                        (t) => t.includes(attack) && winning.has(keyOf(t)),
                    );
                    if (!hasAnswer) survives = false;
                }
                if (!survives) {
                    next.delete(key);
                    changed = true;
                }
            }
            winning = next;
            yield snap(
                `Iteration ${iteration}: ${winning.size} placement(s) still have an answer to every attack.`,
                5,
                { guards: k, winning: winning.size, iteration },
            );
            step += 1;
        }

        if (winning.size > 0) {
            answer = k;
            const first = [...winning].sort()[0] as string;
            witness = first.split(",").map((x) => Number(x));
            reset();
            for (const v of witness) setN(vertices[v] as string, "pivot");
            yield snap(
                `k = ${k} guards win forever; witness placement ${witness.map((v) => vertices[v]).join(",")}.`,
                6,
                {
                    guards: k,
                    winning: winning.size,
                    witness: witness.map((v) => vertices[v]).join(","),
                },
            );
            step += 1;
        }
    }

    reset();
    for (const v of witness) setN(vertices[v] as string, "sorted");
    yield snap(
        answer > 0
            ? `Eternal domination number = ${answer}.`
            : "No guard count up to V can defend this graph.",
        7,
        { guards: answer },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of guards as mobile tokens. After the attacker names a vertex, the guards may each step once, and somebody has to be standing on the attacked vertex. A guard count works if the defender can keep answering forever, which is a safety game: the good placements are those where every attack has an answer that lands in another good placement.",
        invariants: [
            "The number of guards never changes during the game.",
            "A placement stays in the winning set only if every attack has a response inside the winning set.",
            "The winning set only shrinks during the fixpoint iteration.",
        ],
        correctness:
            "The greatest fixpoint of the predecessor operator is exactly the set of placements from which the defender can avoid losing forever: staying inside it gives a strategy for every attack, and any placement outside it has a finite losing sequence. Since placements are symmetric multisets and the defender may choose the initial one, the first k with a nonempty fixpoint is the eternal domination number.",
        complexityRationale:
            "There are C(V+k-1, k) placements of k indistinguishable guards. Each placement has at most Delta^k moves, and each fixpoint round checks every attack against those moves. Summing over the tested k gives the stated bound; the placement graph is stored explicitly.",
        uses: [
            "Security patrolling and mobile sensor coverage",
            "Studying defensive graph games and their parameters",
            "Benchmarking fixpoint and safety-game solvers",
        ],
        references: [
            "Burger, Cockayne, Grundy, Mynhardt, and Winter, Infinite order domination in graphs, 2004",
            "Klostermeyer and Mynhardt, Eternal domination: a survey, 2021",
        ],
        workedExample:
            "On a 5-cycle one guard fails: the attacker picks a vertex two steps away and the guard cannot arrive in one move. Two guards succeed: keep them two vertices apart, and whichever vertex is attacked, one guard is at distance at most one and can step onto it while the other stays put.",
    },
    id: "eternal-domination",
    name: "Eternal Domination",
    category: "graph",
    complexity: { time: "O(C(V+k-1,k) * Delta^k * V)", space: "O(C(V+k-1,k) * Delta^k)" },
    defaultInput: {
        graph: { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "try k = 1, 2, ... guards",
        "enumerate every placement of k guards",
        "for each placement, consider every vertex the attacker may choose",
        "the defender must move guards so one lands on the attacked vertex",
        "a placement is winning if every attack has a winning response",
        "iterate until the winning set stops shrinking",
        "stop at the first k that has a winning placement",
        "done: report the eternal domination number",
    ],
};

export default module;
