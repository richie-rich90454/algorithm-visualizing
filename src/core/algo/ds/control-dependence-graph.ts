/**
 * control-dependence-graph.ts – Control Dependence Graph
 *
 * The control dependence graph (CDG) records which nodes decide whether
 * another node executes. It is built from postdominance: for a CFG edge a -> b
 * where b does not postdominate a, every node from a up to the immediate
 * postdominator of b gains a control dependence edge to b. Compilers use it
 * for scheduling, dead-code reasoning, and program slicing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:  O(n^2) with iterative set intersection
 *   Space:  O(n^2) for the postdominator sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - CFG nodes and edges are always drawn.
 *   - Nodes under analysis are COMPARING.
 *   - Control dependence edges are drawn as PATH edges.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every node postdominates itself.
 *   - The exit node postdominates every node that can reach it.
 *   - y is control dependent on x only when y does not postdominate x.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** The Control Dependence Graph generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { edges?: Array<[number, number]>; exit?: number } | null) ?? {};
    const rawEdges: Array<[number, number]> = Array.isArray(task.edges)
        ? task.edges
        : [
              [0, 1],
              [1, 2],
              [1, 3],
              [2, 4],
              [3, 4],
              [4, 5],
          ];
    // The analysis is cubic in the node count, and a node id outside the graph
    // makes the immediate-postdominator walk cycle, so bound and filter both.
    const nodeCount = Math.min(40, Math.max(0, ...rawEdges.flat()) + 1);
    const cfgEdges = rawEdges.filter(
        ([a, b]) =>
            Number.isInteger(a) &&
            Number.isInteger(b) &&
            a >= 0 &&
            b >= 0 &&
            a < nodeCount &&
            b < nodeCount,
    );
    const exit = Math.min(
        nodeCount - 1,
        Math.max(0, typeof task.exit === "number" ? Math.trunc(task.exit) : nodeCount - 1),
    );
    const succ: number[][] = Array.from({ length: nodeCount }, () => []);
    for (const [a, b] of cfgEdges) {
        succ[a]?.push(b);
    }

    const pdom: Array<Set<number>> = Array.from({ length: nodeCount }, (_, node) =>
        node === exit
            ? new Set([exit])
            : new Set(Array.from({ length: nodeCount }, (_, other) => other)),
    );
    let step = 0;
    const cdEdges: string[] = [];

    const build = (message: string, line: number, hot: Set<number>): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: nodeCount }, (_, node) => ({
            id: `n-${node}`,
            type: "node" as const,
            label: `N${node}`,
            value: node,
            state: hot.has(node) ? "comparing" : node === exit ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { node },
        }));
        const edges: VisualEdge[] = cfgEdges.map(([a, b]) => ({
            id: `cfg-${a}-${b}`,
            sourceId: `n-${a}`,
            targetId: `n-${b}`,
            label: "cfg",
            state: hot.has(a) && hot.has(b) ? "active" : "idle",
            directed: true,
        }));
        for (const edge of cdEdges) {
            const [from, to] = edge.split("->").map(Number);
            edges.push({
                id: `cd-${from}-${to}`,
                sourceId: `n-${from}`,
                targetId: `n-${to}`,
                label: "control",
                state: "path",
                directed: true,
            });
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: { nodes: nodeCount, controlEdges: cdEdges.length },
        };
    };

    yield build("Control-flow graph with entry N0 and exit at the sink.", 0, new Set([0]));
    step += 1;

    yield build(
        "Initialize each postdominator set to all nodes, and the exit to itself.",
        1,
        new Set([exit]),
    );
    step += 1;

    let rounds = 0;
    let changed = true;
    while (changed) {
        changed = false;
        rounds += 1;
        for (let node = 0; node < nodeCount; node += 1) {
            if (node === exit) {
                continue;
            }
            const children = succ[node] ?? [];
            let next: Set<number>;
            if (children.length === 0) {
                next = new Set([node]);
            } else {
                next = new Set(pdom[children[0] ?? 0] ?? []);
                for (const child of children.slice(1)) {
                    const childSet = pdom[child] ?? new Set<number>();
                    next = new Set([...next].filter((value) => childSet.has(value)));
                }
            }
            next.add(node);
            const current = pdom[node] ?? new Set<number>();
            const differs =
                next.size !== current.size || [...next].some((value) => !current.has(value));
            if (differs) {
                pdom[node] = next;
                changed = true;
            }
        }
    }

    for (let node = 0; node < nodeCount; node += 1) {
        const set = [...(pdom[node] ?? new Set<number>())].sort((a, b) => a - b);
        const frame = build(
            `Postdominators of N${node} converge to {${set.join(", ")}} after ${rounds} round(s).`,
            2,
            new Set([node]),
        );
        frame.meta.postdom = set.join(",");
        frame.meta.node = node;
        yield frame;
        step += 1;
    }

    const immediate = (node: number): number | null => {
        const strict = [...(pdom[node] ?? new Set<number>())].filter((value) => value !== node);
        if (strict.length === 0) {
            return null;
        }
        for (const candidate of strict) {
            if (
                strict.every(
                    (other) => other === candidate || (pdom[candidate] ?? new Set()).has(other),
                )
            ) {
                return candidate;
            }
        }
        return null;
    };

    const ipdom: Array<number | null> = Array.from({ length: nodeCount }, (_, node) =>
        immediate(node),
    );
    for (let node = 0; node < nodeCount; node += 1) {
        const value = ipdom[node];
        const frame = build(
            value === null
                ? `N${node} has no strict postdominator; it is the exit.`
                : `Immediate postdominator of N${node} is N${value}.`,
            3,
            new Set([node]),
        );
        frame.meta.ipdom = value === null ? "none" : value;
        frame.meta.node = node;
        yield frame;
        step += 1;
    }

    for (const [a, b] of cfgEdges) {
        if ((pdom[a] ?? new Set()).has(b)) {
            yield build(
                `Edge N${a}->N${b}: N${b} postdominates N${a}, so no dependence.`,
                4,
                new Set([a, b]),
            );
            step += 1;
            continue;
        }
        yield build(
            `Edge N${a}->N${b}: N${b} does not postdominate N${a}, so walk upward.`,
            4,
            new Set([a, b]),
        );
        step += 1;
        const stop = ipdom[b];
        let cursor: number | null = a;
        while (cursor !== null && cursor !== stop) {
            cdEdges.push(`${cursor}->${b}`);
            yield build(`Add control dependence N${cursor}->N${b}.`, 5, new Set([cursor, b]));
            step += 1;
            cursor = ipdom[cursor];
        }
    }

    const frame = build(
        "Done: control dependence edges connect each branch to the nodes it controls.",
        6,
        new Set(),
    );
    frame.meta.cdEdges = [...cdEdges].sort();
    yield frame;
}

/** The Control Dependence Graph module, registered with the engine. */
const module: AlgorithmModule = {
    id: "control-dependence-graph",
    name: "Control Dependence Graph",
    category: "production-systems",
    complexity: { time: "O(n^2) build", space: "O(n^2)" },
    defaultInput: {
        edges: [
            [0, 1],
            [1, 2],
            [1, 3],
            [2, 4],
            [3, 4],
            [4, 5],
        ],
        exit: 5,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the control-flow graph with entry and exit",
        "postdominator set of a node starts as the node itself",
        "intersect successor sets until the sets stop changing",
        "immediate postdominator is the closest strict postdominator",
        "for each edge a to b where b does not postdominate a",
        "walk from a up to the immediate postdominator of b, adding x to b",
        "done: control dependence edges connect each branch to its controlled nodes",
    ],
    education: {
        intuition:
            "A node is control dependent on a branch when the branch decides whether the node runs. Postdominance captures that: b postdominates a if every path from a to the exit passes b. If b does not postdominate a, some path escapes b, so b is controlled by a. Walking from a up to b's immediate postdominator assigns the dependence to the right branch.",
        invariants: [
            "Every node postdominates itself.",
            "Postdominator sets are nested along any path to the exit.",
            "The immediate postdominator is the closest strict postdominator.",
        ],
        correctness:
            "The iterative intersection computes the greatest fixed point of PD(n) = {n} union the intersection of PD(successors), which is exactly the set of nodes on every path from n to the exit. For an edge a -> b with b not in PD(a), the walk from a stops at ipdom(b); each visited x lies on the escaping path and is therefore a branch that controls b. Nodes where b postdominates a never gain an edge, matching the definition.",
        complexityRationale:
            "Each round intersects sets of size at most n for each node, and at most n rounds change anything, giving O(n^2) set work in the worst case. Storing one set per node costs O(n^2) space.",
        uses: [
            "Program slicing and dependence analysis",
            "Instruction scheduling in compilers",
            "Software testing based on control dependence",
        ],
        references: [
            'J. Ferrante, K. Ottenstein, J. Warren, "The Program Dependence Graph and Its Use in Optimization", ACM TOPLAS 1987',
            'K. Pingali, G. Bilardi, "Optimal Control Dependence Computation and the Roman Chariots Problem", ACM TOPLAS 1997',
        ],
        workedExample:
            "In the diamond 0->1, 1->2, 1->3, 2->4, 3->4, 4->5, node 4 postdominates 1, so the branch does not control the merge. Nodes 2 and 3 do not postdominate 1, so both are control dependent on 1, giving the edges 1->2 and 1->3.",
    },
};

export default module;
