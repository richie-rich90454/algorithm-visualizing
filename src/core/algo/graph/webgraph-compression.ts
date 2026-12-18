/**
 * webgraph-compression.ts – WebGraph-Style Adjacency Compression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Web graphs are huge but highly repetitive: neighbors of similar pages
 * overlap heavily. The WebGraph scheme exploits this by ordering vertices so
 * related pages sit close together, then encoding each adjacency list relative
 * to an earlier reference list. Runs shared with the reference become short
 * copy pointers, and everything else is written as a gap from the previous
 * neighbor id. Delta coding plus reference intervals shrink an adjacency list
 * to a fraction of its raw size while remaining exactly decodable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E * d) in the worst case for overlap scanning
 *   Space: O(V + E) for the adjacency lists and the token stream
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being encoded is YELLOW (active).
 *   - Its chosen reference is ORANGE (comparing); encoded neighbors are GREEN.
 *   - Meta carries the token stream so a decoder can reconstruct every list.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The token stream decodes back to the exact sorted adjacency lists.
 *   - Copy tokens always point to an earlier vertex.
 *   - Gap tokens are non-negative after sorting.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D", "E"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C", "E"],
        E: ["A", "D", "F"],
        F: ["E", "G"],
        G: ["F", "H"],
        H: ["G"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const neighbors = new Map<string, number[]>();
    for (const label of labels) {
        const list = [...new Set((adjacency[label] ?? []).filter((n) => indexOf.has(n)))]
            .map((n) => indexOf.get(n) as number)
            .sort((a, b) => a - b);
        neighbors.set(label, list);
    }

    const edgeAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        edgeAdjacency[label] = (adjacency[label] ?? []).filter((n) => label < n && indexOf.has(n));
    }
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(edgeAdjacency);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const order = [...labels].sort(
        (a, b) =>
            (neighbors.get(b)?.length ?? 0) - (neighbors.get(a)?.length ?? 0) || (a < b ? -1 : 1),
    );
    const references: Array<string | null> = [];
    const tokens: string[] = [];
    const originalSize = labels.reduce(
        (sum, label) => sum + (neighbors.get(label)?.length ?? 0),
        0,
    );
    let step = 0;

    const snap = (
        message: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            order,
            tokens: [...tokens],
            originalSize,
            compressedSize: tokens.length,
            ratio: originalSize === 0 ? 0 : tokens.length / originalSize,
            references: [...references],
            ...extra,
        },
    });

    const paint = (current: string | null, reference: string | null): void => {
        for (const node of nodes) node.state = "unvisited";
        if (current) {
            const node = byId.get(`node-${current}`);
            if (node) node.state = "active";
        }
        if (reference) {
            const node = byId.get(`node-${reference}`);
            if (node) node.state = "comparing";
        }
        for (const node of nodes) {
            if (node.state !== "unvisited") continue;
            const index = indexOf.get(node.label);
            if (current && index !== undefined && (neighbors.get(current) ?? []).includes(index)) {
                node.state = "visited";
            }
        }
        for (const edge of edges) edge.state = "idle";
    };

    paint(null, null);
    yield snap(`Order vertices by decreasing degree: ${order.join(", ")}.`, 0);
    step += 1;

    for (const vertex of order) {
        const vIndex = indexOf.get(vertex) as number;
        const vList = neighbors.get(vertex) ?? [];
        paint(vertex, null);
        yield snap(`Encode ${vertex} with ${vList.length} neighbor(s).`, 1);
        step += 1;

        yield snap(`${vertex} sorted neighbors: [${vList.map((i) => labels[i]).join(", ")}].`, 2);
        step += 1;

        let reference: string | null = null;
        let bestOverlap = 0;
        for (const candidate of order) {
            if (candidate === vertex) break;
            const refList = neighbors.get(candidate) ?? [];
            const overlap = vList.filter((value) => refList.includes(value)).length;
            if (overlap > bestOverlap) {
                bestOverlap = overlap;
                reference = candidate;
            }
        }
        const refList = reference ? (neighbors.get(reference) ?? []) : [];
        references.push(bestOverlap >= 2 ? reference : null);
        paint(vertex, bestOverlap >= 2 ? reference : null);
        yield snap(
            bestOverlap >= 2 && reference
                ? `Best reference for ${vertex} is ${reference} with overlap ${bestOverlap}.`
                : `No reference shares at least two neighbors with ${vertex}; encode it with gaps only.`,
            3,
            { overlap: bestOverlap },
        );
        step += 1;

        const local: string[] = [];
        let position = 0;
        let previous = -1;
        while (position < vList.length) {
            let runStart = -1;
            let runLength = 0;
            for (let start = 0; start < refList.length; start += 1) {
                let length = 0;
                while (
                    position + length < vList.length &&
                    start + length < refList.length &&
                    vList[position + length] === refList[start + length]
                ) {
                    length += 1;
                }
                if (length > runLength) {
                    runLength = length;
                    runStart = start;
                }
            }
            if (reference && runLength >= 2) {
                local.push(`copy:${reference}:${runStart}:${runLength}`);
                tokens.push(`${vertex}|copy:${reference}:${runStart}:${runLength}`);
                paint(vertex, reference);
                yield snap(
                    `Copy ${runLength} neighbor(s) from ${reference}[${runStart}..${runStart + runLength - 1}].`,
                    4,
                );
                step += 1;
                position += runLength;
                previous = vList[position - 1] as number;
            } else {
                const value = vList[position] as number;
                const gap = value - previous;
                local.push(`gap:${gap}`);
                tokens.push(`${vertex}|gap:${gap}`);
                position += 1;
                previous = value;
            }
        }
        const gapCount = local.filter((token) => token.startsWith("gap")).length;
        const copyCount = local.length - gapCount;
        yield snap(
            `${vertex}: ${copyCount} copy token(s) and ${gapCount} gap token(s); compressed size now ${tokens.length}.`,
            5,
        );
        step += 1;
        yield snap(
            `Running total: ${tokens.length} tokens for ${originalSize} neighbor entries.`,
            4,
            {
                vertexTokens: local,
            },
        );
        step += 1;
    }

    for (const node of nodes) node.state = "sorted";
    const ratio = originalSize === 0 ? 0 : tokens.length / originalSize;
    yield snap(
        `Compression complete: ${tokens.length} tokens for ${originalSize} entries (ratio ${ratio.toFixed(2)}).`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "webgraph-compression",
    name: "WebGraph Compression",
    category: "graph",
    complexity: { time: "O(E * d)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D", "E"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C", "E"],
            E: ["A", "D", "F"],
            F: ["E", "G"],
            G: ["F", "H"],
            H: ["G"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order vertices by decreasing degree",
        "for each vertex v in that order:",
        "  sort v's neighbors by vertex id",
        "  pick an earlier reference u with the largest overlap",
        "  copy maximal runs shared with u as intervals, encode the remaining neighbors as gaps, and add v's token count to the compressed size",
        "done: a compressed adjacency encoding",
    ],
    education: {
        intuition:
            "Adjacency lists in real graphs repeat themselves: two vertices that link to the same community share long identical runs. Instead of storing those runs twice, WebGraph points the second list at the first and copies intervals, then writes only the leftovers as differences from the previous id. Sorting makes both tricks possible.",
        invariants: [
            "Every copy token refers to a vertex processed earlier.",
            "The concatenation of copy and gap tokens reproduces the sorted neighbor list exactly.",
            "Gap values are non-negative because neighbors are sorted.",
            "The compressed size equals the total number of emitted tokens.",
        ],
        correctness:
            "Sorting a neighbor list makes ids increasing, so a gap token id - previous is never negative. A copy token appends the exact slice of the reference list that matched at that position, and the greedy loop advances by the length of that slice. Gap tokens advance one position at a time. Since every position is consumed exactly once and each token appends the same ids that were consumed, decoding the stream reconstructs the original list. The token count is therefore a faithful measure of the encoding.",
        complexityRationale:
            "For each vertex the algorithm scans every earlier reference and compares runs up to the list length, which is O(E * d) in the worst case. The adjacency lists and token stream are linear in the graph size, O(V + E).",
        uses: [
            "Compressing web crawls and social graphs",
            "Shipping large graphs to mobile or embedded devices",
            "Fast random access to adjacency lists during graph mining",
            "Teaching reference-based and delta-based compression",
        ],
        references: [
            "Boldi and Vigna, The WebGraph Framework I: Compression Techniques, 2004",
            "Boldi, Cereda, Vigna, and others, The WebGraph Framework II: Codes for the World-Wide Web, 2004",
            "Gonzalez, Low, Gu, Bickson, and Guestrin, PowerGraph, 2012",
        ],
        workedExample:
            "Suppose D has neighbors A, B, C, E and A has neighbors B, C, D, E. D's sorted list is A, B, C, E, and the reference A contains B, C, D, E. The run B, C matches, so D emits copy:A:0:2, then a gap for A and a gap for E. Decoding copies B, C and adds the two gaps back, recovering A, B, C, E exactly with four tokens instead of four raw ids and no reference sharing.",
    },
};

export default module;
