/**
 * plumtree-gossip.ts - Plumtree Epidemic Broadcast
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plumtree keeps a spanning tree of eager links that carry full messages and a
 * lazy mesh that carries only message ids. A node that gets a new message
 * forwards it eagerly down its tree links and announces the id on its lazy
 * links. A duplicate eager message means the eager graph has a redundant edge,
 * so the receiver prunes it. A lazy announcement for an unseen message makes
 * the receiver graft that link and pull the full message. The result is the
 * delivery guarantee of flooding with far fewer full messages.
 *
 * The simulation uses a small deterministic graph, processes events round by
 * round, and records every delivery, prune, and graft.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) for n nodes and m links per broadcast
 *   Space: O(n + m) for the links and the delivered set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per peer; delivered peers are green and the source is blue.
 *   - Eager links are solid and lazy links are faint.
 *   - The link touched by the current event is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface PlumtreeEvent {
    from: number;
    to: number;
    kind: "eager" | "lazy" | "prune" | "graft" | "full";
}

interface PlumtreeStep {
    round: number;
    kind: string;
    from: number;
    to: number;
    delivered: number;
    deliveredNodes: number[];
    fullMessages: number;
    lazyMessages: number;
    prunes: number;
    grafts: number;
    duplicates: number;
    eagerEdges: Array<[number, number]>;
    lazyEdges: Array<[number, number]>;
}

interface PlumtreeResult {
    steps: PlumtreeStep[];
    neighbors: number[][];
    summary: {
        deliveredNodes: number[];
        allDelivered: boolean;
        fullMessages: number;
        lazyMessages: number;
        prunes: number;
        grafts: number;
        duplicates: number;
        eagerEdges: Array<[number, number]>;
        lazyEdges: Array<[number, number]>;
    };
}

/** A deterministic three-regular-ish graph: ring links plus a chord. */
function buildNeighbors(nodeCount: number): number[][] {
    const sets = Array.from({ length: nodeCount }, () => new Set<number>());
    for (let u = 0; u < nodeCount; u += 1) {
        for (const offset of [1, -1, 3]) {
            const v = (((u + offset) % nodeCount) + nodeCount) % nodeCount;
            if (v !== u) {
                sets[u]!.add(v);
                sets[v]!.add(u);
            }
        }
    }
    return sets.map((set) => [...set].sort((a, b) => a - b));
}

/** Run one Plumtree broadcast and record the state after each event. */
export function simulatePlumtree(nodeCount: number): PlumtreeResult {
    const n = Math.max(2, Math.min(10, Math.floor(nodeCount) || 2));
    const neighbors = buildNeighbors(n);
    const parent = new Array<number>(n).fill(-1);
    const order: number[] = [0];
    parent[0] = 0;
    for (const u of order) {
        for (const v of neighbors[u]!) {
            if (parent[v] === -1) {
                parent[v] = u;
                order.push(v);
            }
        }
    }

    const eager = neighbors.map((list, u) => new Set(list.filter((v) => parent[v] === u)));
    const lazy = neighbors.map((list, u) => new Set(list.filter((v) => parent[v] !== u)));

    // Simulate churn: one leaf lost its eager parent, one chord is redundant,
    // and one tree link is missing, so the lazy mesh has real repairs to make.
    if (n >= 6) {
        eager[0]!.delete(5);
        lazy[0]!.add(5);
        eager[1]!.delete(4);
        lazy[1]!.add(4);
        eager[3]!.add(4);
        lazy[3]!.delete(4);
    }
    const delivered = Array.from({ length: n }, () => new Set<number>());
    const requested = new Array<boolean>(n).fill(false);
    delivered[0]!.add(0);

    let fullMessages = 0;
    let lazyMessages = 0;
    let prunes = 0;
    let grafts = 0;
    let duplicates = 0;
    const steps: PlumtreeStep[] = [];

    const flatten = (sets: Set<number>[]): Array<[number, number]> => {
        const edges: Array<[number, number]> = [];
        sets.forEach((set, u) => {
            for (const v of [...set].sort((a, b) => a - b)) edges.push([u, v]);
        });
        return edges;
    };

    const record = (round: number, kind: string, from: number, to: number): void => {
        steps.push({
            round,
            kind,
            from,
            to,
            delivered: delivered.filter((set) => set.size > 0).length,
            deliveredNodes: delivered.flatMap((set, node) => (set.size > 0 ? [node] : [])),
            fullMessages,
            lazyMessages,
            prunes,
            grafts,
            duplicates,
            eagerEdges: flatten(eager),
            lazyEdges: flatten(lazy),
        });
    };

    record(0, "source", -1, 0);
    const events: PlumtreeEvent[] = [];
    for (const v of [...eager[0]!].sort((a, b) => a - b))
        events.push({ from: 0, to: v, kind: "eager" });
    for (const v of [...lazy[0]!].sort((a, b) => a - b))
        events.push({ from: 0, to: v, kind: "lazy" });

    let round = 1;
    while (events.length > 0 && round <= 200) {
        events.sort((a, b) => a.from - b.from || a.to - b.to || a.kind.localeCompare(b.kind));
        const next: PlumtreeEvent[] = [];
        for (const event of events) {
            if (event.kind === "eager" || event.kind === "full") {
                if (!delivered[event.to]!.has(0)) {
                    delivered[event.to]!.add(0);
                    fullMessages += 1;
                    for (const v of [...eager[event.to]!].sort((a, b) => a - b)) {
                        next.push({ from: event.to, to: v, kind: "eager" });
                    }
                    for (const v of [...lazy[event.to]!].sort((a, b) => a - b)) {
                        next.push({ from: event.to, to: v, kind: "lazy" });
                    }
                    record(round, event.kind === "full" ? "pull" : "deliver", event.from, event.to);
                } else {
                    duplicates += 1;
                    next.push({ from: event.to, to: event.from, kind: "prune" });
                    record(round, "duplicate", event.from, event.to);
                }
            } else if (event.kind === "lazy") {
                lazyMessages += 1;
                if (!delivered[event.to]!.has(0) && !requested[event.to]) {
                    requested[event.to] = true;
                    next.push({ from: event.to, to: event.from, kind: "graft" });
                    record(round, "announce", event.from, event.to);
                }
            } else if (event.kind === "graft") {
                grafts += 1;
                eager[event.to]!.add(event.from);
                lazy[event.to]!.delete(event.from);
                next.push({ from: event.to, to: event.from, kind: "full" });
                record(round, "graft", event.from, event.to);
            } else if (event.kind === "prune" && eager[event.to]!.has(event.from)) {
                eager[event.to]!.delete(event.from);
                lazy[event.to]!.add(event.from);
                prunes += 1;
                record(round, "prune", event.from, event.to);
            }
        }
        events.splice(0, events.length, ...next);
        round += 1;
    }

    const deliveredNodes = delivered.flatMap((set, node) => (set.size > 0 ? [node] : []));
    return {
        steps,
        neighbors,
        summary: {
            deliveredNodes,
            allDelivered: deliveredNodes.length === n,
            fullMessages,
            lazyMessages,
            prunes,
            grafts,
            duplicates,
            eagerEdges: flatten(eager),
            lazyEdges: flatten(lazy),
        },
    };
}

/** Node and link entities for one step. */
function makeEntities(nodeCount: number, step: PlumtreeStep): VisualEntity[] {
    const delivered = new Set(step.deliveredNodes);
    const entities: VisualEntity[] = [];
    for (let node = 0; node < nodeCount; node += 1) {
        let state: EntityState = delivered.has(node) ? "visited" : "idle";
        if (node === 0) state = "sorted";
        if (node === step.from || node === step.to) state = "active";
        entities.push({
            id: `node-${node}`,
            type: "node" as const,
            label: `${node}`,
            value: node,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { node, delivered: delivered.has(node) },
        });
    }
    return entities;
}

/** Directed eager and lazy links, with the active one highlighted. */
function makeEdges(step: PlumtreeStep): VisualEdge[] {
    const edges: VisualEdge[] = [];
    const active = (u: number, v: number) =>
        (step.from === u && step.to === v) || (step.from === v && step.to === u);
    for (const [u, v] of step.eagerEdges) {
        edges.push({
            id: `eager-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "E",
            state: active(u, v) ? "active" : "sorted",
            directed: true,
        });
    }
    for (const [u, v] of step.lazyEdges) {
        edges.push({
            id: `lazy-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "L",
            state: active(u, v) ? "active" : "idle",
            directed: true,
        });
    }
    return edges;
}

/** The Plumtree generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nodes?: number } | null) ?? {};
    const nodeCount = Math.max(2, Math.min(10, Math.floor(Number(task.nodes ?? 6)) || 6));
    const result = simulatePlumtree(nodeCount);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(nodeCount, {
            round: 0,
            kind: "init",
            from: -1,
            to: -1,
            delivered: 0,
            deliveredNodes: [],
            fullMessages: 0,
            lazyMessages: 0,
            prunes: 0,
            grafts: 0,
            duplicates: 0,
            eagerEdges: [],
            lazyEdges: [],
        }),
        edges: [],
        description: `Plumtree starts on ${nodeCount} peers with a spanning tree of eager links and a lazy mesh for the rest.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { nodes: nodeCount, phase: "init" },
    };
    step += 1;

    for (const record of result.steps) {
        let line = 8;
        let description = "";
        if (record.kind === "source") {
            line = 1;
            description =
                "The source delivers the message and prepares to push it to its eager children.";
        } else if (record.kind === "deliver") {
            line = 3;
            description = `Peer ${record.to} receives a new message from ${record.from}, forwards it eagerly, and announces it lazily.`;
        } else if (record.kind === "duplicate") {
            line = 4;
            description = `Peer ${record.to} already has the message from ${record.from}, so it sends a prune.`;
        } else if (record.kind === "announce") {
            line = 2;
            description = `Peer ${record.from} announces only the id to lazy peer ${record.to}.`;
        } else if (record.kind === "pull") {
            line = 6;
            description = `A pulled message arrives in full from ${record.from} to ${record.to}.`;
        } else if (record.kind === "graft") {
            line = 5;
            description = `Peer ${record.to} asks ${record.from} to graft after an unseen lazy announcement.`;
        } else if (record.kind === "prune") {
            line = 7;
            description = `The prune from ${record.from} moves peer ${record.to} from the eager tree to the lazy mesh.`;
        } else {
            line = 6;
            description = `A pulled message arrives in full from ${record.from} to ${record.to}.`;
        }
        yield {
            stepNumber: step,
            entities: makeEntities(nodeCount, record),
            edges: makeEdges(record),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                round: record.round,
                kind: record.kind,
                delivered: record.deliveredNodes,
                fullMessages: record.fullMessages,
                lazyMessages: record.lazyMessages,
                prunes: record.prunes,
                grafts: record.grafts,
                duplicates: record.duplicates,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(nodeCount, {
            round: 0,
            kind: "quiet",
            from: -1,
            to: -1,
            delivered: result.summary.deliveredNodes.length,
            deliveredNodes: result.summary.deliveredNodes,
            fullMessages: result.summary.fullMessages,
            lazyMessages: result.summary.lazyMessages,
            prunes: result.summary.prunes,
            grafts: result.summary.grafts,
            duplicates: result.summary.duplicates,
            eagerEdges: result.summary.eagerEdges,
            lazyEdges: result.summary.lazyEdges,
        }),
        edges: [],
        description: "No messages are pending, so the broadcast has quiesced.",
        codeLineNumber: 8,
        layout: "graph",
        meta: { phase: "quiet" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(nodeCount, {
            round: 0,
            kind: "done",
            from: -1,
            to: -1,
            delivered: result.summary.deliveredNodes.length,
            deliveredNodes: result.summary.deliveredNodes,
            fullMessages: result.summary.fullMessages,
            lazyMessages: result.summary.lazyMessages,
            prunes: result.summary.prunes,
            grafts: result.summary.grafts,
            duplicates: result.summary.duplicates,
            eagerEdges: result.summary.eagerEdges,
            lazyEdges: result.summary.lazyEdges,
        }),
        edges: [],
        description: `Done: ${result.summary.deliveredNodes.length}/${nodeCount} peers delivered the message with ${result.summary.fullMessages} full sends, ${result.summary.grafts} graft(s), and ${result.summary.prunes} prune(s).`,
        codeLineNumber: 9,
        layout: "graph",
        meta: {
            phase: "done",
            fullMessages: result.summary.fullMessages,
            lazyMessages: result.summary.lazyMessages,
            grafts: result.summary.grafts,
            prunes: result.summary.prunes,
            duplicates: result.summary.duplicates,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flooding a network is reliable but wasteful because every link carries the full payload. Plumtree splits the links: a tree carries the payload once, and the remaining mesh carries only tiny ids. If the tree misses someone, the id announcement lets them pull the payload. If the tree sends a duplicate, that link is pruned. The tree repairs itself around the actual message flow.",
        invariants: [
            "Every peer receives the message at most once through the eager tree.",
            "A prune is sent only after a duplicate eager delivery.",
            "A graft is requested only for an unseen message announced lazily.",
            "Lazy announcements never carry the payload, only its id.",
        ],
        correctness:
            "The eager links always form a connected subgraph rooted at the source, so every peer is reachable along eager pushes. When a duplicate arrives, the receiver knows that link is redundant and moves it to the lazy mesh without disconnecting the sender, because the message already reached the receiver another way. When a lazy announcement arrives for an unseen message, the receiver grafts the announcer and pulls the payload, restoring reachability. Delivery is therefore complete, and the payload travels once per eager delivery plus once per pull.",
        complexityRationale:
            "Each link generates a bounded number of events, and every event updates constant-size sets, so a broadcast costs O(n + m) work. The delivered set and the eager and lazy adjacency sets use O(n + m) space.",
        uses: [
            "Efficient cluster-wide broadcast and configuration propagation",
            "Gossip layers in blockchains and distributed databases",
            "Teaching push-pull epidemic protocols and self-repairing trees",
        ],
        references: [
            "Leitao, Pereira, and Rodrigues, Epidemic Broadcast Trees, SRDS 2007",
            "Jelasity, Gossip, in Self-Star Properties in Complex Information Systems, 2005",
        ],
        workedExample:
            "On six peers the source pushes to its two tree children and announces to its lazy peer. One child delivers to the next level while the other receives a duplicate from a chord, prunes it, and later pulls a missed peer through the lazy mesh. Every peer ends with the message while the payload count stays below a full flood.",
    },
    id: "plumtree-gossip",
    name: "Plumtree Gossip",
    category: "parallel-distributed",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: { nodes: 6 },
    visualType: "graph",
    run,
    pseudocode: [
        "build a spanning tree of eager links and mark the rest lazy",
        "the source delivers the message and pushes it to eager children",
        "it announces only the message id to lazy peers",
        "a node that receives a new message forwards it eagerly and announces lazily",
        "a duplicate eager message means the link is redundant, so send a prune",
        "a lazy announcement for an unseen message triggers a graft and a pull",
        "the pulled message arrives in full and the link becomes eager",
        "pruned links move back to the lazy set",
        "repeat rounds until no messages are pending",
        "done: every node has delivered the message exactly once",
    ],
};

export default module;
