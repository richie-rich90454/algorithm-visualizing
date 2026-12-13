/**
 * dominance-frontier.ts – Dominance frontiers from a control-flow graph.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A node x dominates a node y when every path from the entry to y passes
 * through x. The dominance frontier of x is the set of nodes y such that x
 * dominates a predecessor of y but does not strictly dominate y itself. These
 * sets are exactly the join points where a definition made in x may need a
 * phi function, which is why the computation is central to SSA construction.
 *
 * The dominator sets are found by intersecting the sets of every predecessor,
 * the immediate dominator is the closest strict dominator, and the frontier is
 * built by walking each predecessor up the dominator tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for the iterative dominators plus O(edges x depth) for walks
 *   Space: O(n^2) for the dominator sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The join node being processed is CYAN (active).
 *   - The node walking up the dominator tree is YELLOW (comparing).
 *   - Nodes already in a frontier are MAGENTA (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The dominator relation is a tree ordered by set inclusion.
 *   - A node with a single predecessor contributes nothing new to frontiers.
 *   - The entry node has an empty dominance frontier.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type EdgeTuple = [string, string];

interface Task {
    nodes?: string[];
    edges?: EdgeTuple[];
    start?: string;
}

const DEFAULT_NODES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_EDGES: EdgeTuple[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
    ["E", "D"],
    ["E", "F"],
];

/**
 * The Dominance Frontier generator.
 *
 * @param input `{ nodes, edges, start }` – a directed control-flow graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const nodes = task.nodes ?? DEFAULT_NODES;
    const edges = task.edges ?? DEFAULT_EDGES;
    const start = task.start ?? nodes[0] ?? "A";

    const preds = new Map<string, string[]>();
    for (const node of nodes) {
        preds.set(node, []);
    }
    for (const [from, to] of edges) {
        preds.get(to)?.push(from);
    }

    const reachable = new Set<string>();
    const queue = [start];
    reachable.add(start);
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const [from, to] of edges) {
            if (from === current && !reachable.has(to)) {
                reachable.add(to);
                queue.push(to);
            }
        }
    }

    const dom = new Map<string, Set<string>>();
    for (const node of reachable) {
        dom.set(node, node === start ? new Set([start]) : new Set(reachable));
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (const node of reachable) {
            if (node === start) {
                continue;
            }
            const incoming = (preds.get(node) ?? []).filter((p) => reachable.has(p));
            if (incoming.length === 0) {
                continue;
            }
            const next = new Set<string>([node]);
            const first = dom.get(incoming[0] as string) as Set<string>;
            for (const candidate of first) {
                let inAll = true;
                for (const p of incoming) {
                    if (!(dom.get(p) as Set<string>).has(candidate)) {
                        inAll = false;
                        break;
                    }
                }
                if (inAll) {
                    next.add(candidate);
                }
            }
            const current = dom.get(node) as Set<string>;
            if (next.size !== current.size) {
                dom.set(node, next);
                changed = true;
            }
        }
    }

    const idom = new Map<string, string | null>();
    for (const node of reachable) {
        if (node === start) {
            idom.set(node, null);
            continue;
        }
        const strict = [...(dom.get(node) as Set<string>)].filter((d) => d !== node);
        let best: string | null = null;
        for (const candidate of strict) {
            if (best === null || (dom.get(candidate) as Set<string>).size > (dom.get(best) as Set<string>).size) {
                best = candidate;
            }
        }
        idom.set(node, best);
    }

    const parentMap = new Map<string, string | null>();
    for (const node of reachable) {
        parentMap.set(node, idom.get(node) ?? null);
    }
    const ids = [...reachable];
    const treeNodes = makeTreeNodes(parentMap, ids);
    const treeEdges = makeTreeEdges(parentMap, ids);
    const byId = new Map(treeNodes.map((node) => [node.id.slice("node-".length), node]));

    const frontier = new Map<string, Set<string>>();
    for (const node of reachable) {
        frontier.set(node, new Set());
    }

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: treeNodes.map((node) => ({ ...node })),
            edges: treeEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };
    const frontierObject = (): Record<string, string[]> => {
        const out: Record<string, string[]> = {};
        for (const [node, set] of frontier) {
            out[node] = [...set].sort();
        }
        return out;
    };
    const resetStates = (): void => {
        for (const node of treeNodes) {
            node.state = "unvisited";
        }
    };

    yield frame(`Read control-flow graph with ${nodes.length} nodes and ${edges.length} edges.`, 0, {
        start,
        edges: edges.map(([a, b]) => `${a}->${b}`),
    });

    for (const node of [...reachable].sort()) {
        yield frame(`Dominators of ${node}: {${[...(dom.get(node) as Set<string>)].sort().join(", ")}}.`, 0, {
            node,
            dominators: [...(dom.get(node) as Set<string>)].sort(),
        });
    }

    resetStates();
    for (const node of ids) {
        const entity = byId.get(node);
        if (entity) {
            entity.state = node === start ? "sorted" : "visited";
        }
    }
    yield frame(
        `Immediate dominators: ${ids
            .filter((n) => n !== start)
            .map((n) => `${n}←${idom.get(n) ?? "?"}`)
            .join(", ")}.`,
        1,
        { idom: Object.fromEntries(ids.map((n) => [n, idom.get(n) ?? "none"])) },
    );

    for (const join of [...reachable].sort()) {
        const incoming = (preds.get(join) ?? []).filter((p) => reachable.has(p));
        if (incoming.length < 2 || join === start) {
            continue;
        }
        resetStates();
        const joinEntity = byId.get(join);
        if (joinEntity) {
            joinEntity.state = "active";
        }
        yield frame(
            `Join ${join} has predecessors [${incoming.join(", ")}]; compute its frontier contributions.`,
            2,
            { join, predecessors: incoming },
        );

        for (const pred of incoming) {
            let runner: string = pred;
            const stop = idom.get(join) ?? null;
            resetStates();
            if (joinEntity) {
                joinEntity.state = "active";
            }
            const predEntity = byId.get(runner);
            if (predEntity) {
                predEntity.state = "comparing";
            }
            yield frame(`Walk from predecessor ${pred} up the dominator tree.`, 3, {
                join,
                runner,
            });
            let guard = 0;
            while (runner !== stop && guard < reachable.size + 1) {
                (frontier.get(runner) as Set<string>).add(join);
                resetStates();
                const joinNode = byId.get(join);
                if (joinNode) {
                    joinNode.state = "active";
                }
                for (const [node, set] of frontier) {
                    if (set.size > 0) {
                        const entity = byId.get(node);
                        if (entity) {
                            entity.state = "highlight";
                        }
                    }
                }
                const runnerEntity = byId.get(runner);
                if (runnerEntity) {
                    runnerEntity.state = "comparing";
                }
                yield frame(`Add ${join} to the frontier of ${runner}.`, 4, {
                    join,
                    runner,
                    frontier: frontierObject(),
                });
                runner = idom.get(runner) ?? stop ?? runner;
                guard += 1;
            }
            resetStates();
            const stopEntity = byId.get(stop ?? join);
            if (stopEntity) {
                stopEntity.state = "sorted";
            }
            yield frame(
                stop === null
                    ? `Stop at the entry node ${join}.`
                    : `Stop at the immediate dominator ${stop} of ${join}.`,
                5,
                { join, runner, stop: stop ?? "none" },
            );
        }
    }

    resetStates();
    for (const [node, set] of frontier) {
        if (set.size > 0) {
            const entity = byId.get(node);
            if (entity) {
                entity.state = "highlight";
            }
        }
    }
    yield frame("Dominance frontiers complete.", 6, { frontier: frontierObject() });
}

/** The Dominance Frontier module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A dominator is a node that every path to another node must pass through. The dominance frontier of x collects the join points just past the region x controls: nodes with a predecessor dominated by x that x does not itself strictly dominate. Those are exactly the places where definitions from different branches merge and may need phi functions.",
        invariants: [
            "The dominators of a node always contain the node and the entry.",
            "Dominator sets along a path are nested by inclusion.",
            "The immediate dominator is the strict dominator with the largest dominator set.",
        ],
        correctness:
            "The iterative dataflow equation for dominators starts from the full reachable set and only intersects predecessor sets, so it converges to the greatest fixed point, which is the true dominator relation: a node is in every predecessor's dominator set exactly when all paths to it pass through that node. Because dominator sets are totally ordered on any path, the strict dominator with the largest set is the immediate dominator. The walk from a predecessor p upward adds y to every node that dominates p until reaching the immediate dominator of y, which by definition is exactly the set of nodes that dominate a predecessor of y without strictly dominating y.",
        complexityRationale:
            "There are n nodes and each dominator set has at most n entries, so the fixed-point iteration costs O(n^2) set operations per round and at most n rounds. The frontier walks move up a tree of depth O(n) for each of O(m) predecessor edges, giving O(m n) worst case. Storing every dominator set takes O(n^2) space.",
        uses: [
            "Constructing static single assignment form",
            "Placing phi functions during compiler optimization",
            "Analyzing control dependence in program graphs",
        ],
        references: [
            "Cytron, Ferrante, Rosen, Wegman, Zadeck, Efficiently Computing Static Single Assignment Form, POPL 1991",
            "Cooper, Harvey, Kennedy, A Simple, Fast Dominance Algorithm, Software Practice and Experience 2001",
        ],
        workedExample:
            "In the graph A→B, A→C, B→D, C→D, D→E, E→D, E→F, node D has three predecessors. Walking from B, C, and E up the dominator tree adds D to the frontier of B, C, E, and D itself, because D is a join that D does not strictly dominate.",
    },
    id: "dominance-frontier",
    name: "Dominance Frontier",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: {
        nodes: DEFAULT_NODES,
        edges: DEFAULT_EDGES,
        start: "A",
    },
    visualType: "tree",
    run,
    pseudocode: [
        "compute dominator sets by intersecting predecessor sets",
        "derive the immediate dominator of every node",
        "for each join node with two or more predecessors",
        "walk from each predecessor up the dominator tree",
        "add the join node to the frontier of each visited node",
        "stop the walk at the join node's immediate dominator",
        "return every dominance frontier set",
    ],
};

export default module;
