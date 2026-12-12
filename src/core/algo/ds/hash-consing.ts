/**
 * hash-consing.ts – Hash Consing.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hash consing interns immutable nodes. Before a node is allocated, its
 * constructor arguments are combined into a key and looked up in a table. If
 * the key is present, the existing node is returned; otherwise a fresh node is
 * created and the key recorded. Every structurally equal value therefore ends
 * up as one shared object, so equality becomes a pointer comparison and memory
 * is saved whenever a program rebuilds the same shape.
 *
 * This is distinct from a hash map or a HAMT: those store user keys, while
 * hash consing stores the *identity* of immutable nodes and makes duplicate
 * construction collapse to the same reference.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   intern: O(1) expected with a hash table
 *   space:  O(u) for u distinct nodes instead of O(total constructions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One CELL per canonical node, labeled id and constructor.
 *   - A fresh node is ACTIVE; a reused node is SORTED.
 *   - The request being processed is echoed in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal keys map to equal ids, and the table never has two ids per key.
 *   - A hit allocates nothing.
 *   - The canonical node count never decreases.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface NodeRequest {
    label: string;
    left: number | null;
    right: number | null;
}

interface CanonicalNode {
    id: number;
    label: string;
    left: number;
    right: number;
    key: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nodes?: NodeRequest[] } | null) ?? {};
    const requests: NodeRequest[] = Array.isArray(task.nodes)
        ? task.nodes.slice(0, 30)
        : [
              { label: "a", left: null, right: null },
              { label: "b", left: null, right: null },
              { label: "+", left: 0, right: 1 },
              { label: "a", left: null, right: null },
              { label: "b", left: null, right: null },
              { label: "+", left: 3, right: 4 },
          ];

    const table = new Map<string, number>();
    const canonical: CanonicalNode[] = [];
    const requestToId: number[] = [];
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const entities: VisualEntity[] = canonical.map((node) => ({
            id: `node-${node.id}`,
            type: "cell",
            label: `#${node.id} ${node.label}(${node.left === -1 ? "-" : node.left},${node.right === -1 ? "-" : node.right})`,
            value: node.key,
            state: highlight === node.id ? "active" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(node.id / 4), col: node.id % 4, left: node.left, right: node.right },
        }));
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "cell",
                label: "(table empty)",
                value: "",
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0, left: -1, right: -1 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { unique: canonical.length, ...meta },
        };
        step += 1;
        return frame;
    };

    yield snap("Empty hash-cons table: no immutable nodes are interned yet.", 0, -1, {
        request: -1,
    });

    let hits = 0;
    for (let index = 0; index < requests.length; index += 1) {
        const request = requests[index];
        const left = request.left === null ? -1 : (requestToId[request.left] ?? -1);
        const right = request.right === null ? -1 : (requestToId[request.right] ?? -1);
        const key = `${request.label}(${left},${right})`;
        yield snap(`intern ${request.label}: build the key ${key}.`, 1, -1, {
            request: index,
            key,
        });
        const existing = table.get(key);
        if (existing !== undefined) {
            hits += 1;
            requestToId[index] = existing;
            yield snap(
                `The key ${key} is already stored, so request ${index} reuses node #${existing}.`,
                2,
                existing,
                { request: index, key, id: existing, hit: true },
            );
            continue;
        }
        const id = canonical.length;
        canonical.push({ id, label: request.label, left, right, key });
        table.set(key, id);
        requestToId[index] = id;
        yield snap(`The key is new: allocate node #${id} and record it in the table.`, 3, id, {
            request: index,
            key,
            id,
            hit: false,
        });
    }

    yield snap(
        `Done: ${requests.length} constructions produced ${canonical.length} distinct nodes (${hits} reused).`,
        4,
        -1,
        { request: requests.length, hits, total: requests.length },
    );
}

const module: AlgorithmModule = {
    id: "hash-consing",
    name: "Hash Consing",
    category: "data-structures",
    complexity: { time: "O(1) expected per intern", space: "O(u) distinct nodes" },
    defaultInput: {
        nodes: [
            { label: "a", left: null, right: null },
            { label: "b", left: null, right: null },
            { label: "+", left: 0, right: 1 },
            { label: "a", left: null, right: null },
            { label: "b", left: null, right: null },
            { label: "+", left: 3, right: 4 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty hash-cons table",
        "intern(label, left, right): build the key from the three fields",
        "if the key is already stored, return the existing node id",
        "otherwise allocate a new id and store the key",
        "done: one node per distinct structure, so equality is a pointer check",
    ],
    education: {
        intuition:
            "Hash consing is memoization for constructors. Whenever an immutable node is about to be built, its fields are combined into a key and looked up. If that exact combination was built before, the old node is handed back; otherwise a new one is stored. The result is a graph where every distinct value appears once, which turns structural equality into reference equality and can save a lot of memory in compilers, theorem provers, and symbolic computation.",
        invariants: [
            "One table entry exists per distinct constructor key.",
            "Two requests with the same key return the same node id.",
            "Different keys never share an id.",
            "The canonical node count never decreases.",
        ],
        correctness:
            "The key is built from the label and the canonical ids of the children. By induction on the request order, equal subtrees already have equal ids, so two requests denote the same value exactly when their keys match. The table maps each key to exactly one id, so equal values return the same id and different values receive different ids. A hit returns without allocating, and a miss stores the new id before any later request can see it.",
        complexityRationale:
            "Each intern performs one hash lookup and, on a miss, one insertion, both O(1) expected. Only distinct nodes are kept, so the table uses O(u) space for u distinct structures rather than O(total constructions).",
        uses: [
            "Compilers sharing identical types, constants, and AST nodes",
            "Theorem provers and SAT solvers that need fast structural equality",
            "Functional persistence where repeated shapes are rebuilt often",
        ],
        references: [
            "Ershov, A. P., \"On Programming of Arithmetic Operations\", 1958",
            "Filliatre and Conchon, \"Type-Safe Modular Hash-Consing\", 2006",
        ],
        workedExample:
            "Request a, b, then +(a,b). Each gets a fresh id 0, 1, 2. Request a and b again: their keys already exist, so both reuse 0 and 1 without allocating. Request +(a,b) again: the children resolve to 0 and 1, so the key matches node 2 and it is reused. Six constructions produced three nodes.",
    },
};

export default module;
