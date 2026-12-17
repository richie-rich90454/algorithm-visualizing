/**
 * masstree.ts - Masstree (trie of sorted key-slice nodes).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Masstree stores variable-length keys as a trie whose nodes are small
 * sorted arrays (in the full system, B+ tree nodes). Each level consumes a
 * fixed-size slice of the key, so keys that share a prefix share the upper
 * levels, and a value lives at the entry for the final slice. Lookups and
 * updates descend one level per slice, with a search inside each node.
 *
 * This demo uses two-character slices and sorted arrays, which keeps the
 * structure faithful while making every step visible. It is distinct from a
 * plain character trie: one node stores many slices and the branching factor
 * is driven by the slice size, not by single characters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(len(key) / slice * log B) with node fanout B
 *   Space: O(total key length) worst case, shared prefixes stored once
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Trie nodes are circles; the label lists their sorted entries.
 *   - The node being searched flashes COMPARING; matched layers stay VISITED.
 *   - Edges are labeled with the slice that leads to the child.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Shared prefixes occupy a single chain of upper layers.
 *   - An entry may hold both a value and a child (key "ab" and key "abc").
 *   - Node entries stay sorted, so each search is a binary search.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    slice: string;
    child?: MNode;
    value?: number;
    key?: string;
}

interface MNode {
    id: number;
    depth: number;
    entries: Entry[];
}

const SLICE = 2;

function slicesOf(key: string): string[] {
    const slices: string[] = [];
    for (let index = 0; index < key.length; index += SLICE) {
        slices.push(key.slice(index, index + SLICE));
    }
    if (slices.length === 0) slices.push("");
    return slices;
}

function findEntry(node: MNode, slice: string): { found?: Entry; index: number } {
    let lo = 0;
    let hi = node.entries.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const entry = node.entries[mid] as Entry;
        if (entry.slice === slice) return { found: entry, index: mid };
        if (entry.slice < slice) lo = mid + 1;
        else hi = mid - 1;
    }
    return { index: lo };
}

function insertEntry(node: MNode, entry: Entry, index: number): void {
    node.entries.splice(index, 0, entry);
}

function collectNodes(root: MNode, out: MNode[] = []): MNode[] {
    out.push(root);
    for (const entry of root.entries) {
        if (entry.child) collectNodes(entry.child, out);
    }
    return out;
}

interface MInput {
    operations?: Array<{ op?: "insert" | "delete"; key?: string; value?: number }>;
    queries?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MInput | null) ?? {};
    const operations = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "insert" as const, key: "cat", value: 1 },
              { op: "insert" as const, key: "car", value: 2 },
              { op: "insert" as const, key: "dog", value: 3 },
              { op: "insert" as const, key: "ca", value: 4 },
              { op: "insert" as const, key: "cart", value: 5 },
              { op: "insert" as const, key: "do", value: 6 },
              { op: "delete" as const, key: "dog" },
          ];
    const queries = Array.isArray(task.queries)
        ? task.queries.slice(0, 20)
        : ["cat", "car", "dog", "ca", "cart", "do", "cow"];

    let nextId = 0;
    const root: MNode = { id: nextId, depth: 0, entries: [] };
    nextId += 1;
    let step = 0;

    const nodeLabel = (node: MNode): string =>
        node.entries
            .map((entry) =>
                entry.value !== undefined ? `${entry.slice}=${entry.value}` : entry.slice,
            )
            .join(" ") || "empty";

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<number>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const nodes = collectNodes(root);
        const entities: VisualEntity[] = nodes.map((node) => ({
            id: `mnode-${node.id}`,
            type: "node" as const,
            label: nodeLabel(node),
            value: node.depth,
            state: (highlight.has(node.id)
                ? "comparing"
                : node.entries.length > 0
                  ? "visited"
                  : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: node.depth, entries: node.entries.length },
        }));
        const edges: VisualEdge[] = [];
        for (const node of nodes) {
            for (const entry of node.entries) {
                if (entry.child) {
                    edges.push({
                        id: `medge-${node.id}-${entry.child.id}`,
                        sourceId: `mnode-${node.id}`,
                        targetId: `mnode-${entry.child.id}`,
                        label: entry.slice,
                        state: "idle",
                        directed: true,
                    });
                }
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    const walk = function* (
        key: string,
        value: number | undefined,
        removing: boolean,
    ): Generator<VisualFrame> {
        const slices = slicesOf(key);
        let node = root;
        for (let index = 0; index < slices.length; index += 1) {
            const slice = slices[index] as string;
            const last = index === slices.length - 1;
            yield snap(
                `${removing ? "Delete" : value === undefined ? "Look up" : "Insert"} "${key}": at layer ${index}, searching for slice "${slice}".`,
                1,
                new Set([node.id]),
                { key, slice, layer: index },
            );
            const { found, index: position } = findEntry(node, slice);
            yield snap(
                `"${key}" layer ${index}: ${found ? `entry "${slice}" found` : `entry "${slice}" missing, it belongs at position ${position}`}.`,
                1,
                new Set([node.id]),
                { key, slice, layer: index, found: found !== undefined },
            );
            let entry = found;
            if (!entry) {
                if (removing) {
                    yield snap(
                        `Delete "${key}": slice "${slice}" is absent, so the key is not stored.`,
                        4,
                        new Set([node.id]),
                        { key, removed: false },
                    );
                    return;
                }
                entry = { slice };
                insertEntry(node, entry, position);
                yield snap(
                    `Insert "${key}": create entry "${slice}" in the sorted node at layer ${index}.`,
                    2,
                    new Set([node.id]),
                    { key, slice, layer: index, created: true },
                );
            }
            if (last) {
                if (removing) {
                    const removed = entry.value !== undefined;
                    entry.value = undefined;
                    entry.key = undefined;
                    yield snap(
                        `Delete "${key}": ${removed ? "value removed from the final entry" : "no value was stored"}.`,
                        4,
                        new Set([node.id]),
                        { key, removed },
                    );
                    return;
                }
                if (value === undefined) {
                    const present = entry.value !== undefined;
                    yield snap(
                        `Look up "${key}": final slice entry ${present ? `holds value ${entry.value}` : "holds no value"}.`,
                        4,
                        new Set([node.id]),
                        { key, present, value: present ? (entry.value as number) : -1 },
                    );
                    return;
                }
                entry.value = value;
                entry.key = key;
                yield snap(
                    `Insert "${key}": store value ${value} at the final slice entry.`,
                    4,
                    new Set([node.id]),
                    { key, value, stored: true },
                );
                return;
            }
            if (!entry.child) {
                if (removing || value === undefined) {
                    yield snap(
                        `${removing ? "Delete" : "Look up"} "${key}": slice "${slice}" exists but has no child layer, so the key is not stored.`,
                        4,
                        new Set([node.id]),
                        { key, found: false },
                    );
                    return;
                }
                entry.child = { id: nextId, depth: index + 1, entries: [] };
                nextId += 1;
                yield snap(
                    `Insert "${key}": more slices remain, so attach a new child layer below "${slice}".`,
                    2,
                    new Set([node.id]),
                    { key, slice, layer: index, created: true },
                );
            }
            node = entry.child;
            yield snap(
                `Descend into the child for "${slice}" and continue with the next slice.`,
                3,
                new Set([node.id]),
                { key, layer: index + 1 },
            );
        }
    };

    yield snap(
        "Masstree: keys are cut into two-character slices; the root holds the first slice of every key.",
        0,
        new Set([root.id]),
        { sliceSize: SLICE },
    );

    for (const operation of operations) {
        const key = operation.key ?? "";
        if (operation.op === "delete") yield* walk(key, undefined, true);
        else yield* walk(key, Math.trunc(operation.value ?? 0), false);
    }
    for (const key of queries) yield* walk(key, undefined, false);

    yield snap("Done: values sit in the lowest layer of each key's slice chain.", 5, new Set(), {
        stored: collectNodes(root).reduce(
            (sum, node) => sum + node.entries.filter((entry) => entry.value !== undefined).length,
            0,
        ),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of one node per character, a Masstree consumes a small slice of the key at every level. Each node is a sorted search structure over the slices that appear at that position, so a key with a long shared prefix reuses the same upper chain. Values are attached to the entry for the final slice, and an entry can hold both a value and a child when one key is a prefix of another.",
        invariants: [
            "Entries in every node are sorted by slice.",
            "A value is stored only at the entry for the last slice of its key.",
            "Shared prefixes are represented by a single chain of nodes.",
            "An entry may hold a value and a child at the same time.",
        ],
        correctness:
            "The descent consumes the slices of the key in order, so reaching the final slice means every earlier slice matched. Storing the value on that final entry makes lookup return exactly the value last written for the key, and deleting clears only that entry's value while leaving any longer keys that continue below it intact. Because entries are kept sorted, binary search never misses a present slice.",
        complexityRationale:
            "A key of length L is split into L/slice chunks, so a lookup visits that many nodes, each with a binary search over at most B entries: O((L/slice) log B). Space is proportional to the total number of stored slices, which shares prefixes.",
        uses: [
            "In-memory key-value indexes for databases",
            "Concurrent ordered maps with variable-length keys",
            "Teaching prefix sharing combined with node-level search",
        ],
        references: [
            "Mao, Kohler, and Morris, Cache Craftiness for Fast Multicore Key-Value Storage, EuroSys 2012",
            "Bayer and McCreight, Organization and Maintenance of Large Ordered Indices, 1972",
        ],
        workedExample:
            'Insert "cat" then "car". Both keys begin with slice "ca", so the root has one entry "ca" pointing to a child. That child holds "t"=1 for "cat" and "r"=2 for "car". Inserting "ca" sets a value on the root entry "ca" itself, so the same entry now has both a value and a child.',
    },
    id: "masstree",
    name: "Masstree",
    category: "data-structures",
    complexity: { time: "O((key length / slice) log B)", space: "O(total key length)" },
    defaultInput: {
        operations: [
            { op: "insert", key: "cat", value: 1 },
            { op: "insert", key: "car", value: 2 },
            { op: "insert", key: "dog", value: 3 },
            { op: "insert", key: "ca", value: 4 },
            { op: "insert", key: "cart", value: 5 },
            { op: "insert", key: "do", value: 6 },
            { op: "delete", key: "dog" },
        ],
        queries: ["cat", "car", "dog", "ca", "cart", "do", "cow"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "split each key into fixed-size slices; the root handles the first slice",
        "at each layer, search the current node's sorted entries for the slice",
        "on insert, create the entry (and a child layer if more slices remain)",
        "descend into the child layer and repeat with the next slice",
        "the last slice stores the value; a lookup returns it or reports absent",
        "done: shared prefixes share upper layers and values sit in the lowest layer",
    ],
};

export default module;
