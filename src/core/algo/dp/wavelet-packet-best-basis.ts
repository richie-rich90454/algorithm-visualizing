/**
 * wavelet-packet-best-basis.ts – Wavelet Packet Best Basis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A wavelet packet decomposition is a full binary tree of coefficients: the
 * root is the signal, and each node is split by a low-pass and a high-pass
 * Haar filter into two children of half the length. Any pruning of the tree
 * that keeps the root covered is a valid orthonormal basis. The best basis is
 * the pruning minimizing a cost, here the Shannon entropy of the normalized
 * coefficient energy:
 *
 *   cost(node) = -Σ p_k log2 p_k,   p_k = c_k² / Σ c².
 *
 * The choice is made bottom-up:
 *
 *   best[node] = min( cost(node), best[left] + best[right] ).
 *
 * Keeping a node stops the recursion; splitting it combines the children.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – the tree has O(n) nodes and each is visited once
 *   Space: O(n) for the packets, costs, and choices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - New packets are BLUE nodes (visited).
 *   - The node being processed is YELLOW (comparing).
 *   - Nodes kept in the best basis are GREEN (sorted).
 *   - Edges connect each packet to its parent.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every pruning is an orthonormal basis (the Haar transform is orthogonal).
 *   - Entropy is zero for a packet with a single nonzero coefficient.
 *   - The DP is optimal because the cost of a subtree is independent of the
 *     rest of the tree.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Packet {
    key: string;
    depth: number;
    index: number;
    parent: string | null;
    coeffs: number[];
    left: string | null;
    right: string | null;
    cost: number;
    best: number;
    choice: "keep" | "split";
}

const DEFAULT_SIGNAL = [1, 3, 5, 7, 9, 7, 5, 3];
const INV_SQRT2 = 1 / Math.sqrt(2);

/** Shannon entropy of the normalized coefficient energy. */
function entropy(coeffs: number[]): number {
    let energy = 0;
    for (const c of coeffs) energy += c * c;
    if (energy <= 1e-12) return 0;
    let h = 0;
    for (const c of coeffs) {
        const p = (c * c) / energy;
        if (p > 0) h -= p * Math.log2(p);
    }
    return h;
}

function makeScene(
    packets: Map<string, Packet>,
    current: string | null,
    selected: Set<string>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    for (const packet of packets.values()) {
        let state: VisualEntity["state"] = "visited";
        if (packet.coeffs.length === 1) state = "idle";
        if (packet.key === current) state = "comparing";
        if (selected.has(packet.key)) state = "sorted";
        entities.push({
            id: `node-${packet.key}`,
            type: "node",
            label: packet.coeffs.length === 1 ? `c${packet.index}` : `L${packet.coeffs.length}`,
            value: packet.coeffs.length,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: packet.parent ? `node-${packet.parent}` : "root",
                depth: packet.depth,
                length: packet.coeffs.length,
                cost: Number(packet.cost.toFixed(4)),
                best: Number(packet.best.toFixed(4)),
            },
        });
        if (packet.parent) {
            edges.push({
                id: `edge-${packet.parent}-${packet.key}`,
                sourceId: `node-${packet.parent}`,
                targetId: `node-${packet.key}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { signal?: number[] } | null) ?? {};
    const raw = (
        Array.isArray(task.signal) && task.signal.length > 0 ? task.signal : DEFAULT_SIGNAL
    ).slice(0, 128);
    let length = 1;
    while (length < raw.length) length *= 2;
    const signal: number[] = [];
    for (let i = 0; i < length; i += 1) signal.push(Number(raw[i] ?? 0));

    const packets = new Map<string, Packet>();
    const root: Packet = {
        key: "d0i0",
        depth: 0,
        index: 0,
        parent: null,
        coeffs: [...signal],
        left: null,
        right: null,
        cost: 0,
        best: 0,
        choice: "keep",
    };
    packets.set(root.key, root);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeScene(packets, null, new Set()).entities,
        edges: makeScene(packets, null, new Set()).edges,
        description: `Signal of length ${length} becomes the root wavelet packet.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { length },
    };
    step += 1;

    // Build the full packet tree breadth-first.
    const queue: Packet[] = [root];
    let leaves = 0;
    let firstSplit = true;
    while (queue.length > 0) {
        const packet = queue.shift() as Packet;
        if (packet.coeffs.length <= 1) {
            leaves += 1;
            continue;
        }
        const low: number[] = [];
        const high: number[] = [];
        for (let i = 0; i + 1 < packet.coeffs.length; i += 2) {
            const a = packet.coeffs[i] ?? 0;
            const b = packet.coeffs[i + 1] ?? 0;
            low.push((a + b) * INV_SQRT2);
            high.push((a - b) * INV_SQRT2);
        }
        const leftKey = `d${packet.depth + 1}i${packet.index * 2}`;
        const rightKey = `d${packet.depth + 1}i${packet.index * 2 + 1}`;
        const left: Packet = {
            key: leftKey,
            depth: packet.depth + 1,
            index: packet.index * 2,
            parent: packet.key,
            coeffs: low,
            left: null,
            right: null,
            cost: 0,
            best: 0,
            choice: "keep",
        };
        const right: Packet = {
            key: rightKey,
            depth: packet.depth + 1,
            index: packet.index * 2 + 1,
            parent: packet.key,
            coeffs: high,
            left: null,
            right: null,
            cost: 0,
            best: 0,
            choice: "keep",
        };
        packet.left = leftKey;
        packet.right = rightKey;
        packets.set(leftKey, left);
        packets.set(rightKey, right);
        queue.push(left, right);

        const scene = makeScene(packets, packet.key, new Set());
        yield {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description: `Split ${packet.key} (length ${packet.coeffs.length}) into low-pass and high-pass children.`,
            codeLineNumber: firstSplit ? 1 : 2,
            layout: "tree",
            meta: { length, packets: packets.size },
        };
        step += 1;
        firstSplit = false;
    }

    yield {
        stepNumber: step,
        entities: makeScene(packets, null, new Set()).entities,
        edges: makeScene(packets, null, new Set()).edges,
        description: `Full packet tree built: ${packets.size} nodes and ${leaves} leaves of length one.`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { length, packets: packets.size, leaves },
    };
    step += 1;

    // Bottom-up costs and choices in reverse creation order.
    const order = [...packets.values()].reverse();
    yield {
        stepNumber: step,
        entities: makeScene(packets, null, new Set()).entities,
        edges: makeScene(packets, null, new Set()).edges,
        description: "Process packets bottom-up from the leaves to the root.",
        codeLineNumber: 3,
        layout: "tree",
        meta: { length },
    };
    step += 1;

    for (const packet of order) {
        packet.cost = entropy(packet.coeffs);
        {
            const scene = makeScene(packets, packet.key, new Set());
            yield {
                stepNumber: step,
                entities: scene.entities,
                edges: scene.edges,
                description: `Entropy cost of ${packet.key} is ${packet.cost.toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "tree",
                meta: { length, cost: Number(packet.cost.toFixed(4)) },
            };
            step += 1;
        }

        if (packet.left && packet.right) {
            const left = packets.get(packet.left) as Packet;
            const right = packets.get(packet.right) as Packet;
            const splitCost = left.best + right.best;
            {
                const scene = makeScene(packets, packet.key, new Set());
                yield {
                    stepNumber: step,
                    entities: scene.entities,
                    edges: scene.edges,
                    description: `Compare ${packet.key}: keep ${packet.cost.toFixed(4)} versus split ${splitCost.toFixed(4)}.`,
                    codeLineNumber: 4,
                    layout: "tree",
                    meta: {
                        length,
                        keep: Number(packet.cost.toFixed(4)),
                        split: Number(splitCost.toFixed(4)),
                    },
                };
                step += 1;
            }
            packet.choice = packet.cost <= splitCost ? "keep" : "split";
            packet.best = Math.min(packet.cost, splitCost);
            {
                const scene = makeScene(packets, packet.key, new Set());
                yield {
                    stepNumber: step,
                    entities: scene.entities,
                    edges: scene.edges,
                    description: `${packet.key} chooses to ${packet.choice} with best cost ${packet.best.toFixed(4)}.`,
                    codeLineNumber: 5,
                    layout: "tree",
                    meta: { length, choice: packet.choice, best: Number(packet.best.toFixed(4)) },
                };
                step += 1;
            }
        } else {
            packet.choice = "keep";
            packet.best = packet.cost;
        }
    }

    // Collect the selected basis.
    const selected = new Set<string>();
    const collect = (key: string): void => {
        const packet = packets.get(key);
        if (!packet) return;
        if (packet.choice === "keep" || !packet.left || !packet.right) {
            selected.add(packet.key);
            return;
        }
        collect(packet.left);
        collect(packet.right);
    };
    collect(root.key);

    const nodes = [...packets.values()].map((p) => ({
        key: p.key,
        parent: p.parent,
        cost: Number(p.cost.toFixed(6)),
    }));
    const scene = makeScene(packets, null, selected);
    yield {
        stepNumber: step,
        entities: scene.entities,
        edges: scene.edges,
        description: `Best basis keeps ${selected.size} packets with total cost ${root.best.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "tree",
        meta: {
            length,
            bestCost: Number(root.best.toFixed(6)),
            selected: [...selected],
            nodes,
        },
    };
}

/** The Wavelet Packet Best Basis module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Wavelet packets split a signal into a full tree of frequency bands, and any pruning of that tree that covers the root is a valid orthonormal basis. Different prunings concentrate the energy differently. The best basis picks the pruning with the lowest cost, usually entropy, by deciding at each node whether keeping its coefficients is cheaper than the best cost of its two children.",
        invariants: [
            "Every node's coefficients are an orthonormal transform of the signal.",
            "best[node] is the minimum cost over all prunings of the subtree rooted at node.",
            "A kept node contributes cost(node); a split node contributes best[left] + best[right].",
            "The selected packets form an antichain that covers the root.",
        ],
        correctness:
            "Any pruning of the subtree is either the node itself or a pruning of both children, and these two cases are disjoint and exhaustive. Taking the minimum of the two options at every node therefore gives the optimal pruning by induction from the leaves. The reconstruction collects exactly the kept nodes, which cover the root with no ancestor-descendant pair, so they form a basis.",
        complexityRationale:
            "A length-n signal produces a complete binary tree with 2n-1 nodes. Splitting a node costs time proportional to its length, and the total length per level is n over log n levels, so the tree costs O(n log n). Scoring and comparing each node is O(1) extra. Storing coefficients, costs, and choices takes O(n).",
        uses: [
            "Signal and image compression with adaptive frequency bands",
            "Denoising by selecting sparse packet bases",
            "Feature extraction for audio and biomedical signals",
        ],
        references: [
            "Coifman and Wickerhauser, Entropy-based algorithms for best basis selection, IEEE Transactions on Information Theory 38 (1992)",
            "Mallat, A Wavelet Tour of Signal Processing",
        ],
        workedExample:
            "For the ramp 1, 3, 5, 7, 9, 7, 5, 3, the root entropy is high because energy is spread over several coefficients. Splitting isolates smooth low-frequency content in the low-pass child and small residual detail in the high-pass child, so the DP often keeps some splits and stops at others, depending on which entropy is lower.",
    },
    id: "wavelet-packet-best-basis",
    name: "Wavelet Packet Best Basis",
    category: "dynamic-programming",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { signal: DEFAULT_SIGNAL },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the signal as the root packet",
        "split a packet into a low-pass and a high-pass child",
        "repeat until every packet has length one (the leaves)",
        "cost(node) is the Shannon entropy of its normalized coefficients",
        "best[node] <- min(cost(node), best[left] + best[right])",
        "remember whether keeping the node or splitting is better",
        "done: the kept nodes form the best basis",
    ],
};

export default module;
