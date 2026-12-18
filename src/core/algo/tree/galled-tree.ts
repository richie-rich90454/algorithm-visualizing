/**
 * galled-tree.ts - Recognize a galled phylogenetic network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A phylogenetic network adds reticulation edges to a tree to model
 * recombination or hybridization. It is galled when every reticulation lies in
 * its own gall: a cycle that shares no tree edge with another reticulation's
 * cycle. For a reticulation from u into v, the gall is the cycle made of the
 * reticulation edge plus the tree path from u up to the lowest common ancestor
 * of u and v's tree parent and back down to that parent. If two such paths
 * share a tree edge, the network is not galled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * h + r * h), h = tree height, r = reticulations
 *   Space: O(n) for parents, depths, and edge ownership
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two gall endpoints are YELLOW (comparing).
 *   - The lowest common ancestor is BLUE (highlight).
 *   - Tree edges in a gall are GREEN (path).
 *   - A shared edge is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A tree with no reticulation is trivially galled.
 *   - Each reticulation contributes exactly one gall.
 *   - Sharing a tree edge between two galls breaks the galled property.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface NetworkNode {
    id: string;
    parent?: string | null;
}

interface Reticulation {
    from: string;
    to: string;
}

interface NetworkInput {
    root?: string;
    nodes?: NetworkNode[];
    reticulations?: Reticulation[];
}

const DEFAULT_NODES: NetworkNode[] = [
    { id: "A", parent: null },
    { id: "B", parent: "A" },
    { id: "C", parent: "A" },
    { id: "D", parent: "B" },
    { id: "E", parent: "B" },
    { id: "F", parent: "C" },
    { id: "G", parent: "C" },
    { id: "H", parent: "G" },
    { id: "I", parent: "G" },
];

const DEFAULT_RETICULATIONS: Reticulation[] = [
    { from: "D", to: "F" },
    { from: "H", to: "I" },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NetworkInput | null) ?? {};
    const rawNodes =
        Array.isArray(task.nodes) && task.nodes.length > 0 ? task.nodes : DEFAULT_NODES;
    const rawReticulations = Array.isArray(task.reticulations)
        ? task.reticulations
        : DEFAULT_RETICULATIONS;

    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    for (const raw of rawNodes) {
        if (typeof raw?.id !== "string" || raw.id.length === 0 || parentMap.has(raw.id)) {
            continue;
        }
        const parent = typeof raw.parent === "string" && raw.parent.length > 0 ? raw.parent : null;
        parentMap.set(raw.id, parent);
        ids.push(raw.id);
    }
    if (ids.length === 0) {
        return;
    }
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent !== undefined && parent !== null && !parentMap.has(parent)) {
            parentMap.set(id, null);
        }
    }
    breakParentCycles(parentMap);

    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent !== null && parent !== undefined) {
            children.get(parent)?.push(id);
        }
    }
    const requestedRoot = typeof task.root === "string" ? task.root : undefined;
    const root =
        requestedRoot !== undefined && parentMap.has(requestedRoot)
            ? requestedRoot
            : (ids.find((id) => parentMap.get(id) === null) ?? ids[0]);

    const depth = new Map<string, number>();
    const queue: string[] = [root as string];
    depth.set(root as string, 0);
    while (queue.length > 0) {
        const id = queue.shift() as string;
        for (const child of children.get(id) ?? []) {
            if (depth.has(child)) {
                continue;
            }
            depth.set(child, (depth.get(id) ?? 0) + 1);
            queue.push(child);
        }
    }

    const lca = (a: string, b: string): string | null => {
        let x: string | null = a;
        let y: string | null = b;
        if (!depth.has(a) || !depth.has(b)) {
            return null;
        }
        while ((depth.get(x as string) ?? 0) > (depth.get(y as string) ?? 0)) {
            x = parentMap.get(x as string) ?? null;
        }
        while ((depth.get(y as string) ?? 0) > (depth.get(x as string) ?? 0)) {
            y = parentMap.get(y as string) ?? null;
        }
        while (x !== null && y !== null && x !== y) {
            x = parentMap.get(x) ?? null;
            y = parentMap.get(y) ?? null;
        }
        return x;
    };

    const pathEdges = (from: string, ancestor: string): string[] => {
        const result: string[] = [];
        let current: string | null = from;
        while (current !== null && current !== ancestor) {
            const parent: string | null = parentMap.get(current) ?? null;
            if (parent === null) {
                break;
            }
            result.push(`${parent}->${current}`);
            current = parent;
        }
        return result;
    };

    const baseNodes = makeTreeNodes(parentMap, ids);
    const baseEdges = makeTreeEdges(parentMap, ids);
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }

    const reticulations: Reticulation[] = [];
    for (const raw of rawReticulations) {
        if (
            typeof raw?.from === "string" &&
            typeof raw?.to === "string" &&
            parentMap.has(raw.from) &&
            parentMap.has(raw.to)
        ) {
            reticulations.push({ from: raw.from, to: raw.to });
        }
    }

    let step = 0;
    const extraEdges: VisualEdge[] = [];
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: baseNodes.map((node) => ({
                ...node,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: { ...node.metadata },
            })),
            edges: [
                ...baseEdges.map((edge) => ({ ...edge })),
                ...extraEdges.map((edge) => ({ ...edge })),
            ],
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${ids.length} tree nodes and ${reticulations.length} reticulation edges.`, 0, {
        root,
        reticulations: reticulations.map((r) => `${r.from}->${r.to}`),
    });
    yield emit(`Root the tree at ${root} and record the depth of every node.`, 1, {
        root,
        depths: Object.fromEntries(ids.map((id) => [id, depth.get(id) ?? -1])),
    });

    const owner = new Map<string, number>();
    let galled = true;
    const conflicts: string[] = [];

    for (let index = 0; index < reticulations.length; index += 1) {
        const { from, to } = reticulations[index] as Reticulation;
        const target = parentMap.get(to) ?? null;
        stateOf.set(from, "comparing");
        stateOf.set(to, "comparing");
        extraEdges.push({
            id: `reticulation-${from}-${to}`,
            sourceId: `node-${from}`,
            targetId: `node-${to}`,
            label: "reticulation",
            state: "path",
            directed: true,
        });
        yield emit(
            `Gall ${index + 1}: reticulation ${from} -> ${to}, tree parent of ${to} is ${target ?? "none"}.`,
            2,
            {
                gall: index + 1,
                from,
                to,
                target,
            },
        );

        if (target === null) {
            galled = false;
            stateOf.set(to, "error");
            yield emit(`Reticulation ${from} -> ${to} targets the root, so no gall closes.`, 5, {
                gall: index + 1,
                conflict: true,
            });
            continue;
        }

        const ancestor = lca(from, target);
        if (ancestor === null) {
            galled = false;
            yield emit(
                `No common ancestor for ${from} and ${target}; the network is disconnected.`,
                5,
                {
                    gall: index + 1,
                    conflict: true,
                },
            );
            continue;
        }
        stateOf.set(ancestor, "highlight");
        yield emit(`The lowest common ancestor of ${from} and ${target} is ${ancestor}.`, 3, {
            gall: index + 1,
            ancestor,
        });

        const edges = [...pathEdges(from, ancestor), ...pathEdges(target, ancestor)];
        const shared: string[] = [];
        for (const edge of edges) {
            const previous = owner.get(edge);
            if (previous !== undefined && previous !== index) {
                shared.push(edge);
                conflicts.push(edge);
                galled = false;
            } else {
                owner.set(edge, index);
            }
        }
        for (const edge of edges) {
            const [parent, child] = edge.split("->");
            const edgeEntity = baseEdges.find(
                (candidate) =>
                    candidate.sourceId === `node-${parent}` &&
                    candidate.targetId === `node-${child}`,
            );
            if (edgeEntity !== undefined) {
                edgeEntity.state = shared.includes(edge) ? "error" : "path";
            }
        }
        yield emit(`Gall ${index + 1} marks ${edges.length} tree edge(s) on its cycle.`, 4, {
            gall: index + 1,
            edges,
        });
        yield emit(
            shared.length > 0
                ? `Gall ${index + 1} reuses tree edges ${shared.join(", ")}, so the network is not galled.`
                : `Gall ${index + 1} shares no tree edge with an earlier gall.`,
            5,
            { gall: index + 1, shared, conflict: shared.length > 0 },
        );
    }

    yield emit(
        galled
            ? `Every reticulation has its own gall, so the network is galled.`
            : `Overlapping galls were found, so the network is not galled.`,
        6,
        { galled, galls: reticulations.length, conflicts },
    );
}

const module: AlgorithmModule = {
    id: "galled-tree",
    name: "Galled Tree Recognition",
    category: "tree",
    complexity: { time: "O(n * h + r * h)", space: "O(n)" },
    defaultInput: {
        root: "A",
        nodes: DEFAULT_NODES,
        reticulations: DEFAULT_RETICULATIONS,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree edges and the reticulation edges",
        "root the tree and record each node's depth",
        "for each reticulation, take its source and the tree parent of its target",
        "find the lowest common ancestor of those two endpoints",
        "mark every tree edge on both paths up to the ancestor",
        "if any edge already belongs to another gall, reject the network",
        "report the network as galled with one gall per reticulation",
    ],
    education: {
        intuition:
            "Reticulation edges model recombination, so a phylogenetic network can contain cycles. Galled networks are the tractable middle ground: every cycle is confined to its own gall and galls do not share tree edges. For each reticulation you can trace the cycle by walking from the two parents up to their lowest common ancestor, so detecting overlap is just marking tree edges and checking whether one is claimed twice.",
        invariants: [
            "Each reticulation owns exactly one gall.",
            "A gall consists of one reticulation edge plus a tree path.",
            "A tree edge marked by two galls means the network is not galled.",
        ],
        correctness:
            "For a reticulation u -> v, the unique cycle is the reticulation edge together with the tree path from u to v's tree parent. The union of the two upward paths to their lowest common ancestor is exactly that tree path. Two cycles share a tree edge precisely when the corresponding paths intersect, so marking edges and rejecting any edge claimed by two galls tests the galled condition. If no edge is shared, each biconnected component holds one reticulation and the network is galled by definition.",
        complexityRationale:
            "Rooting and depth assignment visit every node once. Each reticulation walks two rootward paths of length at most the tree height h and then scans the marked edges, so the total is O(r * h) on top of the O(n * h) worst case for repeated ancestor walks. Storage is linear in the nodes plus the edge ownership map.",
        uses: [
            "Reconstructing evolutionary histories with recombination",
            "Deciding when a phylogenetic network has a tractable tree structure",
            "Teaching the boundary between trees and networks in phylogenetics",
        ],
        references: [
            "Gusfield, ReCombinatorics: The Algorithmics of Ancestral Recombination Graphs and Explicit Phylogenetic Networks, MIT Press, 2014",
            "Huson, Rupp, and Scornavacca, Phylogenetic Networks: Concepts, Algorithms and Applications, Cambridge University Press, 2010",
        ],
        workedExample:
            "In the default network, the reticulation D -> F has endpoints D and C, whose lowest common ancestor is A, so it marks A-B, B-D, and A-C. The reticulation H -> I has endpoints H and G, whose lowest common ancestor is G, so it marks only G-H. No edge is claimed twice, and the network is galled with two galls.",
    },
};

export default module;
