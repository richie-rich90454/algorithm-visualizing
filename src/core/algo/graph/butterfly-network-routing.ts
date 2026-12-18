/**
 * butterfly-network-routing.ts – Bit-fixing routing on a butterfly network.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The butterfly network B_n has n+1 levels of 2^n nodes, each node addressed
 * by an n-bit string. Between level s and level s+1 every node x is joined to
 * x (the straight link) and to x ⊕ 2^s (the cross link). Routing from a source
 * to a destination is a bit-fixing walk: at level s look only at bit s, take
 * the cross link when it differs from the destination and the straight link
 * otherwise. After level s that bit matches, so the packet reaches the target
 * at level n after exactly n links.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 2^n) to build the network, O(n) for one route
 *   Space: O(n · 2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current node is YELLOW (active).
 *   - The destination node is BLUE (highlight).
 *   - Nodes and links already used are GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every source–destination pair has exactly one path.
 *   - The path length is always n, independent of the addresses.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ButterflyInput {
    dimension?: number;
    source?: string;
    target?: string;
}

function toBits(value: number, dimension: number): string {
    return value.toString(2).padStart(dimension, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ButterflyInput | null) ?? {};
    const dimension = Math.max(1, Math.min(4, Math.trunc(task.dimension ?? 3)));
    const width = 1 << dimension;
    const labels = Array.from({ length: width }, (_, value) => toBits(value, dimension));
    const known = new Set(labels);

    const source =
        typeof task.source === "string" && known.has(task.source) ? task.source : labels[0];
    const target =
        typeof task.target === "string" && known.has(task.target) ? task.target : labels[width - 1];

    const nodes: VisualEntity[] = [];
    for (let level = 0; level <= dimension; level += 1) {
        for (const label of labels) {
            nodes.push({
                id: `node-${level}-${label}`,
                type: "node",
                label,
                value: label,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { level, label },
            });
        }
    }

    const edges: VisualEdge[] = [];
    for (let level = 0; level < dimension; level += 1) {
        for (const label of labels) {
            const flipped =
                label.slice(0, level) + (label[level] === "1" ? "0" : "1") + label.slice(level + 1);
            edges.push({
                id: `edge-${level}-straight-${label}`,
                sourceId: `node-${level}-${label}`,
                targetId: `node-${level + 1}-${label}`,
                label: "",
                state: "idle",
                directed: false,
            });
            edges.push({
                id: `edge-${level}-cross-${label}`,
                sourceId: `node-${level}-${label}`,
                targetId: `node-${level + 1}-${flipped}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeByEnds = new Map(edges.map((edge) => [`${edge.sourceId}|${edge.targetId}`, edge]));

    let step = 0;
    const frame = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const sourceNode = nodeById.get(`node-0-${source}`);
    const targetNode = nodeById.get(`node-${dimension}-${target}`);
    if (sourceNode) {
        sourceNode.state = "active";
    }
    if (targetNode) {
        targetNode.state = "highlight";
    }

    const path: string[] = [`0:${source}`];
    yield frame(
        `Butterfly B_${dimension}: ${dimension + 1} levels of ${width} nodes. Route ${source} to ${target}.`,
        0,
        { levels: dimension + 1, nodes: nodes.length, edges: edges.length, path: [...path] },
    );

    let current = source;
    yield frame(`Enter the network at level 0 with address ${current}.`, 1, {
        level: 0,
        current,
        target,
        path: [...path],
    });

    for (let level = 0; level < dimension; level += 1) {
        yield frame(`Level ${level}: compare bit ${level} of ${current} with ${target}.`, 2, {
            level,
            current,
            target,
            path: [...path],
        });

        const same = current[level] === target[level];
        yield frame(
            same
                ? `Bit ${level} already matches, so take the straight link.`
                : `Bit ${level} differs, so take the cross link that flips it.`,
            same ? 3 : 4,
            { level, current, target, bit: level, cross: !same, path: [...path] },
        );

        const next = same
            ? current
            : current.slice(0, level) +
              (current[level] === "1" ? "0" : "1") +
              current.slice(level + 1);

        const edge = edgeByEnds.get(`node-${level}-${current}|node-${level + 1}-${next}`);
        if (edge) {
            edge.state = "path";
        }
        const currentNode = nodeById.get(`node-${level}-${current}`);
        if (currentNode) {
            currentNode.state = "path";
        }
        const nextNode = nodeById.get(`node-${level + 1}-${next}`);
        if (nextNode) {
            nextNode.state = "active";
        }

        yield frame(
            `Follow the link from level ${level} to level ${level + 1}: ${current} → ${next}.`,
            6,
            {
                level,
                current,
                next,
                target,
                path: [...path, `${level + 1}:${next}`],
            },
        );

        current = next;
        path.push(`${level + 1}:${current}`);
        yield frame(`Now at level ${level + 1} with address ${current}.`, 5, {
            level: level + 1,
            current,
            target,
            path: [...path],
        });
    }

    yield frame(`All bits match: ${current} equals ${target} at level ${dimension}.`, 7, {
        level: dimension,
        current,
        target,
        path: [...path],
    });
}

const module: AlgorithmModule = {
    id: "butterfly-network-routing",
    name: "Butterfly Network Routing",
    category: "graph",
    complexity: { time: "O(n · 2^n)", space: "O(n · 2^n)" },
    defaultInput: { dimension: 3, source: "000", target: "101" },
    visualType: "graph",
    run,
    pseudocode: [
        "build n+1 levels of 2^n nodes; connect x at level s to x and x⊕2^s at level s+1",
        "current ← source",
        "for s ← 0 to n−1",
        "if bit s of current equals bit s of target, take the straight link",
        "otherwise take the cross link that flips bit s",
        "current ← the level-(s+1) endpoint of the chosen link",
        "highlight the traversed link",
        "done: current equals target at level n",
    ],
    education: {
        intuition:
            "Think of the address as a row of switches, one per level. Level s only cares about bit s: if it already matches the destination, keep it; otherwise flip it. Each level fixes one bit for good, so after n levels every bit matches.",
        invariants: [
            "After processing level s, bits 0 through s of the current address equal the destination.",
            "The walk stays at level s before step s and moves to level s+1 after it.",
            "Each traversed link is either straight or flips exactly bit s.",
        ],
        correctness:
            "The invariant holds initially (no bits processed) and is preserved: level s changes bit s only if needed, and never touches lower bits. After the final level every bit matches, so the address equals the destination. The path is unique because each level offers exactly one link that produces the required bit.",
        complexityRationale:
            "The network has (n+1)·2^n nodes and 2n·2^n links, so building it costs O(n·2^n). A route crosses one link per level, which is O(n).",
        uses: [
            "Fast Fourier transform interconnection networks",
            "Multistage switching fabrics in parallel computers",
            "Explaining bit-fixing and oblivious routing",
        ],
        references: [
            "Leighton, Introduction to Parallel Algorithms and Architectures, 1992",
            "Akers and Krishnamurthy, A Group-Theoretic Model for Symmetric Interconnection Networks, 1989",
        ],
        workedExample:
            "Route 000 to 101 in B_3. Level 0: bit 0 differs, cross to 001. Level 1: bit 1 matches, stay at 001. Level 2: bit 2 differs, cross to 101. Three links, one per level.",
    },
};

export default module;
