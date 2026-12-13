/**
 * buffer-insertion-vlsi.ts - Van Ginneken buffer insertion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a routing tree with edge resistance and capacitance, sink loads and
 * required arrival times, and one buffer type, choose buffer positions that
 * maximize the required arrival time at the source.
 *
 * The tree DP keeps a Pareto frontier of (C, Q) at every node:
 *   C = downstream capacitance seen at the node,
 *   Q = required arrival time at the node.
 *
 * Crossing a wire of resistance R and capacitance Cw transforms a candidate:
 *   Q <- Q - R (Cw / 2 + C),   C <- C + Cw.
 *
 * Merging children adds capacitances and takes the minimum arrival time.
 * Inserting a buffer of input capacitance Cin, output resistance Rout, and
 * intrinsic delay K transforms:
 *   Q <- Q - (K + Rout C),   C <- Cin.
 *
 * A candidate is dominated when another has no more capacitance and no less
 * required arrival time, so only the Pareto frontier survives pruning.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V B^2) in the worst case for V nodes and B frontier entries
 *   Space: O(V B) for the stored frontiers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Finished subtrees are BLUE (visited).
 *   - Nodes chosen for a buffer are GREEN (sorted).
 *   - Edge labels show (resistance, capacitance).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The frontier is exact: pruning never removes an optimal completion.
 *   - Buffer insertion is a tree DP whose merge step is a max-plus product.
 *   - A brute-force enumeration of buffer subsets is the reference oracle.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

interface NodeSpec {
    id: string;
    kind: "source" | "internal" | "sink";
    capacitance?: number;
    required?: number;
}

interface EdgeSpec {
    parent: string;
    child: string;
    resistance: number;
    capacitance: number;
}

interface BufferSpec {
    inputCapacitance: number;
    outputResistance: number;
    intrinsicDelay: number;
}

interface Candidate {
    C: number;
    Q: number;
    buffers: string[];
}

const EPS = 1e-12;

function prune(candidates: Candidate[]): Candidate[] {
    const sorted = [...candidates].sort((a, b) => (Math.abs(a.C - b.C) < EPS ? b.Q - a.Q : a.C - b.C));
    const kept: Candidate[] = [];
    let bestQ = -Infinity;
    for (const cand of sorted) {
        if (cand.Q > bestQ + EPS) {
            kept.push(cand);
            bestQ = cand.Q;
        }
    }
    return kept;
}

function mergeLists(a: Candidate[], b: Candidate[]): Candidate[] {
    const out: Candidate[] = [];
    for (const x of a) {
        for (const y of b) {
            out.push({
                C: x.C + y.C,
                Q: Math.min(x.Q, y.Q),
                buffers: [...x.buffers, ...y.buffers],
            });
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            nodes?: NodeSpec[];
            edges?: EdgeSpec[];
            buffer?: BufferSpec;
        } | null) ?? {};
    const nodeSpecs: NodeSpec[] = task.nodes ?? [
        { id: "S", kind: "source" },
        { id: "a", kind: "internal" },
        { id: "b", kind: "internal" },
        { id: "c", kind: "internal" },
        { id: "t1", kind: "sink", capacitance: 2, required: 30 },
        { id: "t2", kind: "sink", capacitance: 2, required: 32 },
        { id: "t3", kind: "sink", capacitance: 2, required: 28 },
    ];
    const edgeSpecs: EdgeSpec[] = task.edges ?? [
        { parent: "S", child: "a", resistance: 1, capacitance: 1 },
        { parent: "a", child: "b", resistance: 1, capacitance: 1 },
        { parent: "a", child: "c", resistance: 1, capacitance: 1 },
        { parent: "b", child: "t1", resistance: 1, capacitance: 1 },
        { parent: "b", child: "t2", resistance: 1, capacitance: 1 },
        { parent: "c", child: "t3", resistance: 1, capacitance: 1 },
    ];
    const buffer: BufferSpec = task.buffer ?? { inputCapacitance: 2, outputResistance: 1, intrinsicDelay: 1 };

    const ids = nodeSpecs.map((node) => node.id);
    const specById = new Map(nodeSpecs.map((node) => [node.id, node]));
    const parentMap = new Map<string, string | null>();
    for (const id of ids) parentMap.set(id, null);
    for (const edge of edgeSpecs) parentMap.set(edge.child, edge.parent);

    const children = new Map<string, Array<{ id: string; edge: EdgeSpec }>>();
    for (const id of ids) children.set(id, []);
    for (const edge of edgeSpecs) children.get(edge.parent)?.push({ id: edge.child, edge });

    const root = ids.find((id) => parentMap.get(id) === null) ?? ids[0] ?? "S";

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids).map((edge) => {
        const spec = edgeSpecs.find((e) => edge.id === `edge-${e.parent}-${e.child}`);
        return {
            ...edge,
            label: spec ? `${spec.resistance},${spec.capacitance}` : "",
        };
    });

    let step = 0;
    const frontier = new Map<string, Candidate[]>();
    const finished = new Set<string>();
    const buffered = new Set<string>();

    const nodeState = (id: string, active: string | null): EntityState =>
        id === active ? "comparing" : buffered.has(id) ? "sorted" : finished.has(id) ? "visited" : "unvisited";

    const snapshot = (
        description: string,
        line: number,
        active: string | null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            const id = node.id.replace(/^node-/, "");
            const list = frontier.get(id);
            const best = list?.[list.length - 1];
            return {
                ...node,
                label: best ? `${id} Q=${best.Q.toFixed(1)}` : id,
                state: nodeState(id, active),
                metadata: { ...node.metadata, frontier: list?.length ?? 0 },
            };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const summarize = (list: Candidate[]): MetaValue[] =>
        list.map((cand) => [Number(cand.C.toFixed(4)), Number(cand.Q.toFixed(4))]);

    yield snapshot("Buffer insertion on a routing tree: maximize the required arrival time at the source.", 0, null, {
        nodeCount: ids.length,
    });

    const order: string[] = [];
    const postorder = (id: string): void => {
        for (const child of children.get(id) ?? []) postorder(child.id);
        order.push(id);
    };
    postorder(root);

    yield snapshot(`Post-order: ${order.join(", ")}.`, 1, null, { order });

    for (const id of order) {
        const spec = specById.get(id);
        const kids = children.get(id) ?? [];
        if (spec?.kind === "sink") {
            frontier.set(id, [{ C: spec.capacitance ?? 1, Q: spec.required ?? 0, buffers: [] }]);
            finished.add(id);
            yield snapshot(
                `Sink ${id}: one candidate (C=${(spec.capacitance ?? 1).toFixed(2)}, Q=${(spec.required ?? 0).toFixed(2)}).`,
                2,
                id,
                { node: id, frontier: summarize(frontier.get(id) ?? []) },
            );
            continue;
        }

        if (kids.length === 0) {
            frontier.set(id, [{ C: 0, Q: Infinity, buffers: [] }]);
            finished.add(id);
            yield snapshot(`${id} has no load: trivial candidate.`, 2, id, { node: id });
            continue;
        }

        let merged: Candidate[] = [{ C: 0, Q: Infinity, buffers: [] }];
        for (const kid of kids) {
            const childList = frontier.get(kid.id) ?? [];
            const transformed = childList.map((cand) => ({
                C: cand.C + kid.edge.capacitance,
                Q: cand.Q - kid.edge.resistance * (kid.edge.capacitance / 2 + cand.C),
                buffers: [...cand.buffers],
            }));
            yield snapshot(
                `Wire ${id}->${kid.id} (R=${kid.edge.resistance}, Cw=${kid.edge.capacitance}): ${transformed.length} candidate(s) shifted by Elmore delay.`,
                4,
                id,
                { node: id, child: kid.id, wire: summarize(transformed) },
            );
            merged = mergeLists(merged, transformed);
        }

        yield snapshot(
            `Merge the ${kids.length} child frontiers at ${id}: C adds and Q takes the minimum, giving ${merged.length} candidate(s).`,
            3,
            id,
            { node: id, merged: summarize(merged) },
        );

        const withBuffer = spec?.kind === "source"
            ? []
            : merged.map((cand) => ({
                  C: buffer.inputCapacitance,
                  Q: cand.Q - (buffer.intrinsicDelay + buffer.outputResistance * cand.C),
                  buffers: [...cand.buffers, id],
              }));
        if (spec?.kind !== "source") {
            yield snapshot(
                `Buffer at ${id}: Q drops by K + Rout*C = ${buffer.intrinsicDelay} + ${buffer.outputResistance}*C, and C resets to Cin = ${buffer.inputCapacitance}.`,
                5,
                id,
                { node: id, buffered: summarize(withBuffer) },
            );
        }

        const combined = prune([...merged, ...withBuffer]);
        frontier.set(id, combined);
        finished.add(id);
        yield snapshot(
            `Prune dominated pairs at ${id}: ${combined.length} Pareto-optimal candidate(s) remain (sorted by C with strictly increasing Q).`,
            6,
            id,
            { node: id, frontier: summarize(combined) },
        );
    }

    const rootList = frontier.get(root) ?? [];
    const best = rootList.reduce<Candidate | null>(
        (acc, cand) => (acc === null || cand.Q > acc.Q ? cand : acc),
        null,
    );

    yield snapshot(
        best
            ? `At the source ${root}, choose the candidate with maximum Q = ${best.Q.toFixed(3)} (C = ${best.C.toFixed(3)}).`
            : `The source ${root} has no candidate.`,
        7,
        root,
        { bestQ: best?.Q ?? null, bestC: best?.C ?? null },
    );

    for (const id of best?.buffers ?? []) {
        buffered.add(id);
    }

    yield snapshot(
        best
            ? `Answer: best required arrival time ${best.Q.toFixed(3)} with buffers at {${best.buffers.join(", ") || "none"}}.`
            : "Answer: no feasible buffer placement.",
        8,
        null,
        { bestQ: best?.Q ?? null, buffers: best?.buffers ?? [] },
    );
}

const module: AlgorithmModule = {
    id: "buffer-insertion-vlsi",
    name: "Buffer Insertion (Van Ginneken)",
    category: "dynamic-programming",
    complexity: { time: "O(V B^2)", space: "O(V B)" },
    defaultInput: {
        nodes: [
            { id: "S", kind: "source" },
            { id: "a", kind: "internal" },
            { id: "b", kind: "internal" },
            { id: "c", kind: "internal" },
            { id: "t1", kind: "sink", capacitance: 2, required: 30 },
            { id: "t2", kind: "sink", capacitance: 2, required: 32 },
            { id: "t3", kind: "sink", capacitance: 2, required: 28 },
        ],
        edges: [
            { parent: "S", child: "a", resistance: 1, capacitance: 1 },
            { parent: "a", child: "b", resistance: 1, capacitance: 1 },
            { parent: "a", child: "c", resistance: 1, capacitance: 1 },
            { parent: "b", child: "t1", resistance: 1, capacitance: 1 },
            { parent: "b", child: "t2", resistance: 1, capacitance: 1 },
            { parent: "c", child: "t3", resistance: 1, capacitance: 1 },
        ],
        buffer: { inputCapacitance: 2, outputResistance: 1, intrinsicDelay: 1 },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the routing tree with edge resistance and capacitance",
        "process nodes in post-order",
        "at a sink: candidates <- {(load capacitance, required arrival time)}",
        "merge child lists: C <- C1 + C2, Q <- min(Q1, Q2)",
        "add wire delay: Q <- Q - R (Cw / 2 + C); C <- C + Cw",
        "optionally insert a buffer: Q <- Q - (K + Rout C); C <- Cin",
        "prune dominated pairs: keep A over B when C(A) <= C(B) and Q(A) >= Q(B)",
        "at the source choose the candidate with maximum Q",
        "answer: best required arrival time and the buffer positions achieving it",
    ],
    education: {
        intuition:
            "A clock or signal source drives a tree of wires and sinks. Inserting a buffer breaks a long wire into shorter pieces: it adds its own delay but reduces the quadratic wire delay that grows with downstream capacitance. The trade-off is captured by two numbers per node, downstream capacitance and required arrival time, and the best trade-offs form a Pareto frontier.",
        invariants: [
            "Every frontier entry is achievable by some buffer placement in the subtree.",
            "No pruned entry is better in both capacitance and arrival time than a kept one.",
            "Wire and buffer transforms are applied in signal order from sinks back to the source.",
        ],
        correctness:
            "For a fixed buffer placement below a node, the subtree is summarized exactly by its load capacitance and its required arrival time. The wire transform is the Elmore delay formula, and a buffer transform is the standard input-capacitance/output-resistance model. Merging independent children adds loads and takes the tightest arrival time. Pruning is safe because a candidate with larger capacitance and no larger arrival time can never beat the candidate that dominates it, whatever is attached above. Induction over the post-order therefore leaves the exact frontier at the root, and the maximum Q is optimal.",
        complexityRationale:
            "Each node merges its children's frontiers, and a merge of two lists of size B costs O(B^2). Across V nodes this is O(V B^2) time. Storing one frontier per node costs O(V B) space.",
        uses: [
            "Clock and signal net buffering in chip design",
            "Repeater insertion in interconnect planning",
            "Resource allocation along tree-structured networks",
        ],
        references: [
            "van Ginneken, Buffer Placement in Distributed RC-tree Networks for Minimal Elmore Delay, ISCAS 1990",
            "Sapatnekar, Timing, Kluwer Academic Publishers, 2004",
        ],
        workedExample:
            "With unit wires, two sinks of load 2 under b, and one sink under c, the frontier at b contains (C=6, Q=27.5) without a buffer and (C=2, Q=20.5) with one buffer after shifting the 30 and 32 sink deadlines. Pruning keeps both because neither dominates. At a the merged choices trade a larger load for a better arrival time, and the source picks Q=11.5 using a buffer at b.",
    },
};

export default module;
