/**
 * tree-xor-path-count.ts - Counting Tree Paths with a Target XOR
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Give every edge a non-negative weight and fix a target value k. A path
 * between two vertices has XOR equal to the XOR of its edge weights. Root the
 * tree and let prefix[v] be the XOR from the root down to v. Then the path
 * between u and v has XOR prefix[u] xor prefix[v].
 *
 * Every pair is charged to its lowest common ancestor. Process the tree
 * bottom-up keeping a frequency bag of prefixes for each finished subtree.
 * At v, merge the bags of v and its children one part at a time: before a
 * part P is merged, each prefix x in P pairs with the prefixes x xor k already
 * in the accumulated bag. Merging the smaller parts into the largest keeps the
 * total work near-linear.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) expected - small-to-large merging of prefix bags
 *   Space: O(n) for the bags, prefixes, and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - The child part being merged is BLUE (active).
 *   - Finished vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - If all weights are 0 and k = 0, every pair counts, giving n(n - 1) / 2.
 *   - Each pair is counted once, at the moment its second branch is merged.
 *   - The bag of a subtree holds exactly the prefixes of that subtree.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface XorInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    weights?: Record<string, number>;
    target?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as XorInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const weights = task.weights ?? { B: 1, C: 2, D: 3, E: 1, F: 2, G: 3, H: 1 };
    const target = task.target ?? 3;

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    for (const edge of edges) {
        const child = edge.targetId.replace(/^node-/, "");
        edge.label = String(weights[child] ?? 0);
    }

    const adjacency = new Map<string, Array<{ to: string; weight: number }>>(
        ids.map((id) => [id, []]),
    );
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null) {
            const weight = weights[id] ?? 0;
            adjacency.get(parent)?.push({ to: id, weight });
            adjacency.get(id)?.push({ to: parent, weight });
        }
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = id;
        } else {
            children.get(parent)?.push(id);
        }
    }
    const order: string[] = [];
    const stack: string[] = [root];
    while (stack.length > 0) {
        const current = stack.pop() as string;
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    order.reverse();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    const prefix = new Map<string, number>();
    prefix.set(root, 0);
    const walk: string[] = [root];
    for (let q = 0; q < walk.length; q += 1) {
        const u = walk[q] as string;
        for (const entry of adjacency.get(u) ?? []) {
            if (!prefix.has(entry.to)) {
                prefix.set(entry.to, (prefix.get(u) ?? 0) ^ entry.weight);
                walk.push(entry.to);
            }
        }
    }
    const prefixText = ids.map((id) => `${id}:${prefix.get(id) ?? 0}`).join(" ");
    yield snap(`Root the tree at ${root}; prefixes are ${prefixText}.`, 0, {
        root,
        target,
        prefixes: prefixText,
    });

    yield snap(`Process vertices bottom-up, merging prefix bags.`, 1, { target });

    const bags = new Map<string, Map<number, number>>();
    const summarize = (bag: Map<number, number>): string[] =>
        [...bag.entries()].sort((a, b) => a[0] - b[0]).map(([key, count]) => `${key}:${count}`);

    let answer = 0;
    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const parts: Array<{ source: string; bag: Map<number, number> }> = [
            { source: vertex, bag: new Map([[prefix.get(vertex) ?? 0, 1]]) },
        ];
        for (const child of children.get(vertex) ?? []) {
            parts.push({ source: child, bag: bags.get(child) ?? new Map() });
        }
        yield snap(
            `${vertex}: ${parts.length} part(s) to combine: ${parts.map((part) => part.source).join(", ")}.`,
            1,
            { vertex, parts: parts.map((part) => part.source) },
        );

        let largest = 0;
        for (let i = 1; i < parts.length; i += 1) {
            if (
                (parts[i] as { bag: Map<number, number> }).bag.size >
                (parts[largest] as { bag: Map<number, number> }).bag.size
            ) {
                largest = i;
            }
        }
        const seed = parts.splice(largest, 1)[0] as { source: string; bag: Map<number, number> };
        const bag = new Map(seed.bag);
        yield snap(`Start from the largest part ${seed.source} with ${bag.size} key(s).`, 2, {
            vertex,
            seed: seed.source,
            bag: summarize(bag),
        });

        for (const part of parts) {
            if (part.source !== vertex) {
                const childNode = nodeById.get(`node-${part.source}`);
                if (childNode) {
                    childNode.state = "active";
                }
            }
            yield snap(`Merge part ${part.source} into the bag of ${vertex}.`, 3, {
                vertex,
                part: part.source,
            });

            let added = 0;
            for (const [value, count] of part.bag) {
                added += count * (bag.get(value ^ target) ?? 0);
            }
            answer += added;
            yield snap(`This part contributes ${added} pair(s); total ${answer}.`, 3, {
                vertex,
                part: part.source,
                added,
                answer,
            });

            for (const [value, count] of part.bag) {
                bag.set(value, (bag.get(value) ?? 0) + count);
            }
            yield snap(`Bag of ${vertex}: ${summarize(bag).join(", ")}.`, 4, {
                vertex,
                bag: summarize(bag),
            });
        }

        bags.set(vertex, bag);
        if (node) {
            node.state = "sorted";
        }
        yield snap(`Store this bag for ${vertex}.`, 4, { vertex, size: bag.size });
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done: ${answer} path(s) have XOR ${target}.`, 5, { answer, target });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "XOR along a path cancels the shared root prefix: the path XOR of u and v is prefix[u] xor prefix[v]. Charge every pair to its lowest common ancestor and merge the prefix bags of the children there, counting cross pairs with a hash lookup before each merge.",
        invariants: [
            "A subtree bag contains exactly the prefixes of that subtree.",
            "Pairs inside one child were already counted when that child was processed.",
            "Before a part is merged, the accumulated bag holds only prefixes from other branches and from the ancestor vertex.",
        ],
        correctness:
            "Every pair has a unique lowest common ancestor v. When the second of its two branches is merged at v, the first branch is already in the bag, so the lookup x xor k finds it exactly once. Pairs entirely inside one branch are counted recursively, and pairs involving v are counted because v is itself one of the parts. Hence every unordered pair is counted once and only correct pairs are counted.",
        complexityRationale:
            "Each prefix entry moves only when its bag is merged into a bag at least as large, so it moves O(log n) times. Each move costs one hash lookup, giving O(n log n) expected time and O(n) space.",
        uses: [
            "Counting or detecting paths with a given parity or checksum",
            "Network diagnostics where edge labels are bit masks",
            "Explaining small-to-large merging on trees",
            "Reducing path-XOR queries to prefix lookups",
        ],
        references: [
            "S. Halim and F. Halim, Competitive Programming 3, DSU on trees",
            "T. H. Cormen et al., Introduction to Algorithms, 4th ed., hashing",
            "D. E. Knuth, The Art of Computer Programming, Vol. 1, prefix accumulation",
        ],
        workedExample:
            "On the path A-B-C with edge weights 5 and 5, the prefixes are 0, 5, 0. For k = 0 the pair A-C has path XOR 0 and is counted at C. The pairs A-B and B-C have XOR 5, so exactly one pair matches.",
    },
    id: "tree-xor-path-count",
    name: "Tree XOR Path Count",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        weights: { B: 1, C: 2, D: 3, E: 1, F: 2, G: 3, H: 1 },
        target: 3,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and compute prefix[v] for every vertex",
        "for v in post-order: let the parts be v plus the bag of every child",
        "start the bag from the largest part",
        "for each remaining part P: answer += sum over x in P of P[x] * bag[x xor k]",
        "merge P into the bag and store it as the bag of v",
        "done: return answer",
    ],
};

export default module;
