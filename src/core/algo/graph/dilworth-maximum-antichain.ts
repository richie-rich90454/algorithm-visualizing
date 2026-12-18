/**
 * dilworth-maximum-antichain.ts - Dilworth's Theorem via Bipartite Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A partial order arranges elements so some pairs are comparable. An antichain
 * is a set of pairwise incomparable elements, and a chain is a set of pairwise
 * comparable elements. Dilworth's theorem says the largest antichain equals
 * the fewest chains needed to cover every element. Both are found from one
 * bipartite graph: put a left and a right copy of each element and connect
 * left a to right b whenever a < b. A maximum matching gives a minimum vertex
 * cover, and the uncovered elements form a maximum antichain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for the closure and the augmenting-path matching
 *   Space: O(n^2) for the closure matrix and the matching arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matched elements are ORANGE (active).
 *   - The minimum vertex cover is YELLOW (comparing).
 *   - The final maximum antichain is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { elements?: string[]; relations?: Array<[string, string]> };

const DEFAULT_ELEMENTS = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_RELATIONS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
];

/** Read and validate the elements and strict order pairs. */
function normalize(raw: unknown): { elements: string[]; relations: Array<[string, string]> } {
    const task = (raw as Task | null) ?? {};
    const relations: Array<[string, string]> = [];
    if (Array.isArray(task.relations)) {
        for (const item of task.relations) {
            if (
                Array.isArray(item) &&
                typeof item[0] === "string" &&
                typeof item[1] === "string" &&
                item[0] !== item[1]
            ) {
                relations.push([item[0], item[1]]);
            }
        }
    }
    const supplied = Array.isArray(task.elements)
        ? task.elements.filter((x) => typeof x === "string")
        : [];
    const elements = [...new Set([...supplied, ...relations.flatMap(([a, b]) => [a, b])])].sort();
    const known = new Set(elements);
    return {
        elements,
        relations: relations.filter(([a, b]) => known.has(a) && known.has(b)),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { elements, relations } = normalize(input);
    const n = elements.length;
    const indexOf = new Map(elements.map((element, index) => [element, index]));
    const nodes = makeGraphNodes(elements);

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | string[]>,
    ): VisualFrame => {
        for (const node of nodes) node.state = states.get(node.id) ?? "idle";
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: [],
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield snapshot(new Map(), `Poset on ${n} elements with ${relations.length} order pairs.`, 0, {
        elementCount: n,
        relationCount: relations.length,
    });
    step += 1;

    const less: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [a, b] of relations) {
        const ia = indexOf.get(a);
        const ib = indexOf.get(b);
        if (ia !== undefined && ib !== undefined) less[ia]![ib] = true;
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            if (!(less[i]?.[k] ?? false)) continue;
            for (let j = 0; j < n; j += 1) {
                if (less[k]?.[j] ?? false) less[i]![j] = true;
            }
        }
    }

    let comparablePairs = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (less[i]?.[j] ?? false) comparablePairs += 1;
        }
    }
    yield snapshot(new Map(), `Transitive closure has ${comparablePairs} strict comparisons.`, 1, {
        comparablePairs,
    });
    step += 1;

    yield snapshot(
        new Map(),
        "Bipartite view: left copy of a joins right copy of b whenever a < b.",
        2,
        { left: n, right: n },
    );
    step += 1;

    const matchRight = new Array<number>(n).fill(-1);
    const matchLeft = new Array<number>(n).fill(-1);

    const tryKuhn = (u: number, seen: boolean[]): boolean => {
        for (let v = 0; v < n; v += 1) {
            if (!(less[u]?.[v] ?? false) || seen[v]) continue;
            seen[v] = true;
            const partner = matchRight[v] ?? -1;
            if (partner === -1 || tryKuhn(partner, seen)) {
                matchRight[v] = u;
                matchLeft[u] = v;
                return true;
            }
        }
        return false;
    };

    let matchingSize = 0;
    for (let u = 0; u < n; u += 1) {
        if (tryKuhn(u, new Array<boolean>(n).fill(false))) {
            matchingSize += 1;
            const states = new Map<string, EntityState>();
            for (let i = 0; i < n; i += 1) {
                if ((matchLeft[i] ?? -1) !== -1 || (matchRight[i] ?? -1) !== -1) {
                    states.set(`node-${elements[i] ?? ""}`, "active");
                }
            }
            const pairs: string[] = [];
            for (let i = 0; i < n; i += 1) {
                const partner = matchLeft[i] ?? -1;
                if (partner !== -1) pairs.push(`${elements[i]}<${elements[partner]}`);
            }
            yield snapshot(states, `Matching grew to ${matchingSize}: [${pairs.join(", ")}].`, 3, {
                matchingSize,
                pairs,
            });
            step += 1;
        }
    }
    if (matchingSize === 0) {
        yield snapshot(new Map(), "No comparable pair: the matching is empty.", 3, {
            matchingSize: 0,
            pairs: [],
        });
        step += 1;
    }

    const seenLeft = new Array<boolean>(n).fill(false);
    const seenRight = new Array<boolean>(n).fill(false);
    const queue: number[] = [];
    for (let u = 0; u < n; u += 1) {
        if ((matchLeft[u] ?? -1) === -1) {
            seenLeft[u] = true;
            queue.push(u);
        }
    }
    while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) continue;
        for (let v = 0; v < n; v += 1) {
            if (!(less[u]?.[v] ?? false) || seenRight[v]) continue;
            seenRight[v] = true;
            const partner = matchRight[v] ?? -1;
            if (partner !== -1 && !seenLeft[partner]) {
                seenLeft[partner] = true;
                queue.push(partner);
            }
        }
    }

    const cover: string[] = [];
    for (let i = 0; i < n; i += 1) {
        if (!seenLeft[i]) cover.push(`${elements[i] ?? ""}L`);
        if (seenRight[i]) cover.push(`${elements[i] ?? ""}R`);
    }
    const coverStates = new Map<string, EntityState>();
    for (let i = 0; i < n; i += 1) {
        if (!seenLeft[i] || seenRight[i]) coverStates.set(`node-${elements[i] ?? ""}`, "comparing");
    }
    yield snapshot(
        coverStates,
        `Minimum vertex cover of size ${cover.length}: [${cover.join(", ")}].`,
        4,
        { cover, coverSize: cover.length },
    );
    step += 1;

    const antichain: string[] = [];
    for (let i = 0; i < n; i += 1) {
        if (seenLeft[i] && !seenRight[i]) antichain.push(elements[i] ?? "");
    }
    const antichainStates = new Map<string, EntityState>();
    for (const element of antichain) antichainStates.set(`node-${element}`, "sorted");
    yield snapshot(
        antichainStates,
        `Maximum antichain [${antichain.join(", ")}] has width ${antichain.length}.`,
        5,
        { antichain, width: antichain.length },
    );
    step += 1;

    const chainCount = n - matchingSize;
    yield snapshot(
        antichainStates,
        `A minimum chain cover uses ${chainCount} chains, matching the width.`,
        6,
        { chainCount, matchingSize },
    );
    step += 1;

    yield snapshot(
        antichainStates,
        `Done: maximum antichain [${antichain.join(", ")}] with width ${antichain.length}.`,
        7,
        {
            width: antichain.length,
            antichain,
            chainCount,
            matchingSize,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Comparable elements can share a chain, incomparable ones cannot. Build a bipartite graph whose edges encode the order, match as many pairs as possible, and read a minimum vertex cover off the matching. Elements outside the cover are exactly the largest possible antichain.",
        invariants: [
            "The closure matrix stays transitive after every update.",
            "Matching edges never share a left or right copy.",
            "The complement of a minimum vertex cover is an independent set on each side.",
        ],
        correctness:
            "Konig's theorem gives a vertex cover of the same size as a maximum matching. For a poset, a chain cover corresponds to a matching and a minimum cover corresponds to a maximum antichain, so the uncovered elements are pairwise incomparable and their count equals the minimum number of chains. Dilworth's theorem follows.",
        complexityRationale:
            "Warshall-style transitive closure is O(n^3). Kuhn's augmenting path matching is O(n^3) in the worst case, and the alternating search for the cover is O(n^2). The closure and matching tables dominate with O(n^2) space.",
        uses: [
            "Scheduling tasks with partial-order constraints",
            "Finding the longest incomparable set in a hierarchy",
            "Lower bounds on chain decomposition in compilers and databases",
        ],
        references: [
            "Dilworth, A decomposition theorem for partially ordered sets, Annals of Mathematics, 1950",
            "CLRS, Introduction to Algorithms, Chapter 26 on matching",
        ],
        workedExample:
            "For a < b, a < c, b < d, c < d, the maximum matching has size 2, so two chains cover all four elements. The maximum antichain is {b, c} with width 2.",
    },
    id: "dilworth-maximum-antichain",
    name: "Dilworth Maximum Antichain",
    category: "graph",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { elements: DEFAULT_ELEMENTS, relations: DEFAULT_RELATIONS },
    visualType: "graph",
    run,
    pseudocode: [
        "read the elements and the strict order pairs",
        "close the order transitively: a < b and b < c imply a < c",
        "build a bipartite graph with a left and right copy of every element",
        "connect left a to right b whenever a < b",
        "find a maximum matching in this bipartite graph",
        "derive a minimum vertex cover from the matching",
        "return elements outside the cover as a maximum antichain",
        "done: its size equals the minimum number of chains",
    ],
};

export default module;
