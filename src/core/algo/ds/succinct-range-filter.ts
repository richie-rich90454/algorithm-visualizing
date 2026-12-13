/**
 * succinct-range-filter.ts – SuRF-Style Range Emptiness Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A point filter such as a Bloom filter answers "is this key present?". A range
 * filter must answer "is *any* key in [lo, hi] present?", which needs order.
 * SuRF combines a trie over the leading key bits with a short hash of the
 * remaining suffix. The trie answers a query exactly whenever a subtree lies
 * wholly inside or wholly outside the range; at the cut level, the stored
 * suffix bits reject most of the remaining uncertainty. The result has
 * one-sided error: it never says empty when a key is really there.
 *
 * This teaching version stores the top suffix bits of every key below each cut
 * node, which is the same idea as SuRF's hash suffixes with an exact bitmap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(levels) to build per key, O(nodes visited) per query
 *   Space: O(keys * levels + cut nodes * 2^suffixBits)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are trie nodes, labeled by their prefix and, at the cut level,
 *     their stored suffix bits.
 *   - A subtree wholly inside the query turns GREEN (sorted).
 *   - A subtree wholly outside turns RED (error).
 *   - A partially covered node is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No false negatives: a present key in range is always reported.
 *   - False positives shrink as more suffix bits are stored.
 *   - Setting suffix bits to the full suffix makes the filter exact.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A node of the truncated trie. */
export interface RangeFilterNode {
    prefix: number;
    depth: number;
    children: Map<number, RangeFilterNode>;
    suffixes: Set<number>;
}

/** A built range filter. */
export interface RangeFilter {
    bits: number;
    levels: number;
    suffixBits: number;
    root: RangeFilterNode;
}

/** Build a truncated trie with top suffix bits stored at the cut level. */
export function buildRangeFilter(
    keys: number[],
    bits: number,
    levels: number,
    suffixBits: number,
): RangeFilter {
    const L = Math.max(0, Math.min(levels, bits));
    const rem = bits - L;
    const S = Math.max(0, Math.min(suffixBits, rem));
    const root: RangeFilterNode = { prefix: 0, depth: 0, children: new Map(), suffixes: new Set() };
    for (const key of keys) {
        let node = root;
        for (let depth = 0; depth < L; depth += 1) {
            const bit = (key >> (bits - 1 - depth)) & 1;
            if (!node.children.has(bit)) {
                node.children.set(bit, {
                    prefix: (node.prefix << 1) | bit,
                    depth: depth + 1,
                    children: new Map(),
                    suffixes: new Set(),
                });
            }
            node = node.children.get(bit) as RangeFilterNode;
        }
        const suffix = key & ((1 << rem) - 1);
        node.suffixes.add(rem === 0 ? 0 : suffix >> (rem - S));
    }
    return { bits, levels: L, suffixBits: S, root };
}

/**
 * Answer whether any key may lie in [lo, hi].
 *
 * @param filter The built filter.
 * @param lo Inclusive lower bound.
 * @param hi Inclusive upper bound.
 * @param onVisit Optional callback for visualization: (node, status).
 * @returns False only when the range is provably empty.
 */
export function mayContainRange(
    filter: RangeFilter,
    lo: number,
    hi: number,
    onVisit?: (node: RangeFilterNode, status: "inside" | "outside" | "partial" | "match") => void,
): boolean {
    const { bits, levels, suffixBits } = filter;
    const rem = bits - levels;

    const visit = (node: RangeFilterNode): boolean => {
        const width = 1 << (bits - node.depth);
        const low = node.prefix * width;
        const high = low + width - 1;
        if (high < lo || low > hi) {
            onVisit?.(node, "outside");
            return false;
        }
        if (low >= lo && high <= hi) {
            onVisit?.(node, "inside");
            return true;
        }
        onVisit?.(node, "partial");
        if (node.children.size === 0) {
            if (node.suffixes.size === 0) {
                return false;
            }
            if (rem === 0) {
                return true;
            }
            const a = Math.max(lo, low) - low;
            const b = Math.min(hi, high) - low;
            const shift = rem - suffixBits;
            const sa = shift <= 0 ? a : a >> shift;
            const sb = shift <= 0 ? b : b >> shift;
            for (const suffix of node.suffixes) {
                if (suffix >= sa && suffix <= sb) {
                    onVisit?.(node, "match");
                    return true;
                }
            }
            return false;
        }
        for (const child of [...node.children.values()].sort((x, y) => x.prefix - y.prefix)) {
            if (visit(child)) {
                return true;
            }
        }
        return false;
    };

    return visit(filter.root);
}

/** Readable prefix of a node, e.g. "01". */
function prefixLabel(node: RangeFilterNode): string {
    if (node.depth === 0) {
        return "root";
    }
    return node.prefix.toString(2).padStart(node.depth, "0");
}

/** Every node of the truncated trie in breadth-first order. */
function collectNodes(root: RangeFilterNode): RangeFilterNode[] {
    const out: RangeFilterNode[] = [];
    const queue: RangeFilterNode[] = [root];
    while (queue.length > 0) {
        const node = queue.shift() as RangeFilterNode;
        out.push(node);
        for (const child of [...node.children.values()].sort((x, y) => x.prefix - y.prefix)) {
            queue.push(child);
        }
    }
    return out;
}

function nodeId(node: RangeFilterNode): string {
    return `node-${node.depth}-${node.prefix}`;
}

/** Cells for every trie node, with an optional per-node state override. */
function trieCells(
    nodes: RangeFilterNode[],
    levels: number,
    states: Map<string, EntityState>,
): VisualEntity[] {
    return nodes.map((node) => ({
        id: nodeId(node),
        type: "cell" as const,
        label:
            node.depth < levels || node.children.size > 0
                ? `${prefixLabel(node)}@${node.depth}`
                : `${prefixLabel(node)}@${node.depth} {${[...node.suffixes].sort((a, b) => a - b).join(",")}}`,
        value: node.prefix,
        state: states.get(nodeId(node)) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { depth: node.depth, prefix: node.prefix },
    }));
}

/**
 * The range-filter generator.
 *
 * @param input `{ keys, bits, levels, suffixBits, queries }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            keys?: number[];
            bits?: number;
            levels?: number;
            suffixBits?: number;
            queries?: Array<[number, number]>;
        } | null) ?? {};
    const keys = (task.keys ?? [12, 13, 21, 34, 45]).slice(0, 10);
    const bits = Math.max(1, Math.min(8, task.bits ?? 6));
    const levels = Math.max(1, Math.min(bits, task.levels ?? 3));
    const suffixBits = Math.max(0, Math.min(bits - levels, task.suffixBits ?? 2));
    const queries: Array<[number, number]> = task.queries ?? [
        [12, 13],
        [14, 15],
        [8, 15],
        [16, 20],
        [40, 50],
    ];

    let step = 0;
    const filter = buildRangeFilter(keys, bits, levels, suffixBits);
    const nodes = collectNodes(filter.root);

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: trieCells(nodes, filter.levels, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });

    yield frame(
        `Range filter over ${keys.length} key(s) in ${bits} bits, cut after ${filter.levels} level(s), keeping ${filter.suffixBits} suffix bit(s).`,
        0,
        new Map(),
        { keys: keys.length, nodes: nodes.length },
    );

    for (const key of keys) {
        const path: string[] = [];
        let node = filter.root;
        for (let depth = 0; depth < filter.levels; depth += 1) {
            const bit = (key >> (bits - 1 - depth)) & 1;
            node = node.children.get(bit) as RangeFilterNode;
            path.push(`${bit}`);
        }
        yield frame(
            `Insert ${key} (${key.toString(2).padStart(bits, "0")}): walk bits ${path.join("")}.`,
            1,
            new Map([[nodeId(node), "comparing"]]),
            { key, depth: filter.levels },
        );
        const rem = bits - filter.levels;
        const suffix = key & ((1 << rem) - 1);
        const stored = rem === 0 ? 0 : suffix >> (rem - filter.suffixBits);
        yield frame(
            `Cut node ${prefixLabel(node)} keeps suffix bits ${stored} for the rest of ${key}'s code.`,
            2,
            new Map([[nodeId(node), "sorted"]]),
            { key, suffix: stored },
        );
    }

    for (const [lo, hi] of queries) {
        yield frame(`Query [${lo}, ${hi}]: is any stored key in range?`, 3, new Map(), { lo, hi });
        const states = new Map<string, EntityState>();
        const visits: Array<{
            description: string;
            line: number;
            states: Map<string, EntityState>;
        }> = [];
        const answer = mayContainRange(filter, lo, hi, (node, status) => {
            states.set(
                nodeId(node),
                status === "inside"
                    ? "sorted"
                    : status === "outside"
                      ? "error"
                      : status === "match"
                        ? "highlight"
                        : "comparing",
            );
            const text =
                status === "inside"
                    ? `Subtree ${prefixLabel(node)} lies wholly inside the query, so it certainly holds a key.`
                    : status === "outside"
                      ? `Subtree ${prefixLabel(node)} is disjoint from the query – discard it.`
                      : status === "match"
                        ? `Cut node ${prefixLabel(node)} has a suffix compatible with the query – report non-empty.`
                        : `Node ${prefixLabel(node)} is partially covered – descend or compare suffixes.`;
            const line = status === "inside" ? 4 : status === "outside" ? 5 : 6;
            visits.push({ description: text, line, states: new Map(states) });
        });
        for (const visit of visits) {
            yield frame(visit.description, visit.line, visit.states, { lo, hi });
        }
        const actual = keys.some((key) => key >= lo && key <= hi);
        yield frame(
            answer
                ? `Query [${lo}, ${hi}] reports non-empty${actual ? "" : " (a false positive: no key is actually in range)"}.`
                : `Query [${lo}, ${hi}] reports empty – and no key is in range.`,
            7,
            new Map(),
            { lo, hi, answer: answer ? 1 : 0, actual: actual ? 1 : 0 },
        );
    }
}

/** The range filter module, registered with the engine. */
const module: AlgorithmModule = {
    id: "succinct-range-filter",
    name: "Succinct Range Filter",
    category: "data-structures",
    complexity: { time: "O(levels) per key", space: "O(keys * levels)" },
    defaultInput: {
        keys: [12, 13, 21, 34, 45],
        bits: 6,
        levels: 3,
        suffixBits: 2,
        queries: [
            [12, 13],
            [14, 15],
            [8, 15],
            [16, 20],
            [40, 50],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "store the key universe size, trie levels, and suffix bits",
        "for each key: walk its leading bits and create trie nodes",
        "at the cut level keep the top suffix bits of every key below that prefix",
        "to test whether any key lies in [lo, hi], compare ranges from the root",
        "answer yes when a subtree's whole range is inside the query",
        "discard a subtree whose range is disjoint from the query",
        "otherwise descend, or compare suffix bits when the cut level is reached",
        "done: report non-empty if any surviving leaf is compatible",
    ],
    education: {
        intuition:
            "A Bloom filter loses key order, so it cannot answer range questions. SuRF keeps order by storing the first few bits of every key in a trie and only a short hash of the remaining bits. A query walks the trie: fully covered subtrees are immediate yes answers, disjoint subtrees are immediate no answers, and only the boundary is uncertain, where the suffix bits decide most cases.",
        invariants: [
            "Every stored key has a trie path down to the cut level.",
            "A cut node's suffix set contains the top suffix bits of every key below it.",
            "A reported empty range contains no stored key.",
        ],
        correctness:
            "If a key k lies in [lo, hi], its cut prefix is a node on the query walk and its subtree range contains k, so it is never discarded as disjoint. The stored suffix bits include k's, and k's suffix falls in the query's suffix interval, so the cut check succeeds. Hence the filter never reports empty for a non-empty range. A fully covered subtree always holds at least one key because nodes are created only by inserting keys, which justifies the immediate yes answer.",
        complexityRationale:
            "Inserting a key walks at most levels nodes, so building costs O(keys * levels). A query visits at most the nodes whose ranges intersect the range, which is O(levels) full nodes plus the boundary path, and each cut check scans at most 2^suffixBits stored values. Space holds one node per distinct prefix plus the suffix bitmaps at the cut nodes.",
        uses: [
            "Range queries in LSM-based storage engines",
            "Rejecting empty disk reads before fetching a block",
            "Order-preserving approximate membership in databases",
        ],
        references: [
            "H. Zhang, H. Lim, V. Leis, D. G. Andersen, M. Kaminsky, K. Keeton, and A. Pavlo, SuRF: Practical Range Query Filtering with Fast Succinct Tries, SIGMOD 2018",
            "B. H. Bloom, Space/Time Trade-offs in Hash Coding with Allowable Errors, Communications of the ACM 1970",
        ],
        workedExample:
            "With 6-bit keys 12, 13, 21, 34, 45 and a cut after 3 levels, the leaf 001 stores suffix bits {2} from keys 12 (suffix 100) and 13 (101). The query [12, 13] has suffix interval 4..5, whose top bits are 2, so it matches and reports non-empty. The query [14, 15] has suffix interval 6..7, whose top bits are 3, so it is correctly rejected. The query [16, 20] falls under prefix 010 with suffix top bits 0..2, which contains the stored 2, so it reports non-empty even though no key is there: a false positive.",
    },
};

export default module;
