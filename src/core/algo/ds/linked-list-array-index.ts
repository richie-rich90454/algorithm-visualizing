/**
 * linked-list-array-index.ts - Linked List With an Array Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linked list cannot jump to the i-th element; it must follow i next
 * pointers. This module "optimizes" that by allocating an array that stores a
 * pointer to every node. Random access becomes one array lookup, insertion
 * becomes a splice plus a full rebuild of the index, and the data structure is
 * now an array with extra steps. It is a correct implementation of the joke.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) read with the index, O(n) insert to rebuild it
 *   Space: O(n) for the nodes plus O(n) for the index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the linked-list nodes in storage order.
 *   - Row 1 shows the index array of pointers into row 0.
 *   - The node or pointer being touched is YELLOW (comparing); done cells are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ListNode {
    value: number;
    next: number | null;
}

function makeCells(
    nodes: ListNode[],
    index: number[],
    head: number | null,
    listActive: number,
    indexActive: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    nodes.forEach((node, i) => {
        const state: EntityState = i === listActive ? "comparing" : "idle";
        cells.push({
            id: `list-${i}`,
            type: "cell",
            label: `${node.value}${node.next === null ? "" : `->${node.next}`}`,
            value: node.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, next: node.next ?? -1, head: head === i },
        });
    });
    index.forEach((target, i) => {
        const state: EntityState = i === indexActive ? "comparing" : "visited";
        cells.push({
            id: `index-${i}`,
            type: "cell",
            label: `@${target}`,
            value: target,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, target },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            values?: number[];
            readIndex?: number;
            insertAt?: number;
            insertValue?: number;
        } | null) ?? {};
    const values =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.map(Number).slice(0, 12)
            : [10, 20, 30, 40, 50];
    const readIndex = Math.max(0, Math.min(values.length - 1, Math.trunc(task.readIndex ?? 3)));
    const insertAt = Math.max(0, Math.min(values.length, Math.trunc(task.insertAt ?? 2)));
    const insertValue = Number.isFinite(task.insertValue) ? Number(task.insertValue) : 25;

    const nodes: ListNode[] = values.map((value, i) => ({
        value,
        next: i + 1 < values.length ? i + 1 : null,
    }));
    let head: number | null = nodes.length > 0 ? 0 : null;
    let index: number[] = [];

    const buildIndex = (): number[] => {
        const out: number[] = [];
        let at = head;
        let guard = 0;
        while (at !== null && guard <= nodes.length) {
            out.push(at);
            at = nodes[at]?.next ?? null;
            guard += 1;
        }
        return out;
    };
    const walkTo = (position: number): { at: number | null; steps: number } => {
        let at = head;
        let steps = 0;
        while (at !== null && steps < position) {
            at = nodes[at]?.next ?? null;
            steps += 1;
        }
        return { at, steps };
    };

    let step = 0;
    const snap = (
        line: number,
        description: string,
        listActive: number,
        indexActive: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(nodes, index, head, listActive, indexActive),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid" as const,
        meta: {
            listLength: index.length > 0 ? index.length : nodes.length,
            indexLength: index.length,
            ...meta,
        },
    });

    yield snap(
        0,
        `Built a linked list of ${nodes.length} node(s); the head is ${head ?? "null"}.`,
        head ?? -1,
        -1,
    );
    step += 1;

    const walk = walkTo(readIndex);
    for (let s = 0; s <= walk.steps; s += 1) {
        const at = s === 0 ? head : walkTo(s).at;
        yield snap(
            1,
            `Reading index ${readIndex}: followed ${s} next pointer(s), now at node ${at ?? "null"}.`,
            at ?? -1,
            -1,
            {
                readIndex,
                followed: s,
            },
        );
        step += 1;
    }

    index = buildIndex();
    yield snap(2, `Allocated an index array of ${index.length} pointer(s), one per node.`, -1, -1, {
        index: [...index],
    });
    step += 1;

    const direct = index[readIndex];
    yield snap(
        3,
        `Index ${readIndex} is now a single lookup: pointer @${direct ?? -1} gives ${direct === undefined ? "nothing" : nodes[direct]?.value}.`,
        direct ?? -1,
        readIndex,
        {
            readIndex,
            value: direct === undefined ? -1 : (nodes[direct]?.value ?? -1),
        },
    );
    step += 1;

    const newNode: ListNode = { value: insertValue, next: null };
    const newNodeIndex = nodes.length;
    if (insertAt === 0) {
        newNode.next = head;
        nodes.push(newNode);
        head = newNodeIndex;
    } else {
        const before = walkTo(insertAt - 1).at;
        if (before !== null) {
            newNode.next = nodes[before]?.next ?? null;
            nodes.push(newNode);
            if (nodes[before]) nodes[before].next = newNodeIndex;
        }
    }
    yield snap(
        4,
        `Inserted ${insertValue} at position ${insertAt}; the list pointers changed.`,
        newNodeIndex,
        -1,
        {
            insertAt,
            insertValue,
        },
    );
    step += 1;

    index = buildIndex();
    yield snap(
        4,
        `Rebuilt the index in O(n): ${index.length} pointer(s) again. The array did all the work.`,
        -1,
        insertAt,
        {
            index: [...index],
            rebuilt: true,
        },
    );
    step += 1;

    const expected = [...values.slice(0, insertAt), insertValue, ...values.slice(insertAt)];
    const viaIndex = index.map((target) => nodes[target]?.value ?? 0);
    yield snap(
        5,
        `Done: index read ${viaIndex.join(", ")}; plain array ${expected.join(", ")}.`,
        -1,
        -1,
        {
            matchesArray: viaIndex.join(",") === expected.join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "linked-list-array-index",
    name: "Linked List With an Array Index",
    category: "data-structures",
    complexity: { time: "O(1) read, O(n) insert", space: "O(n)" },
    defaultInput: { values: [10, 20, 30, 40, 50], readIndex: 3, insertAt: 2, insertValue: 25 },
    visualType: "grid",
    run,
    pseudocode: [
        "build nodes and link each one to the next",
        "to read index i, follow next i times: O(i) steps",
        "allocate an array of pointers to every node",
        "now reading index i is one lookup: O(1)",
        "to insert at i, splice the list and rebuild the index: O(n)",
        "done: random access is fast again because the array does the work",
    ],
    education: {
        intuition:
            "Linked lists trade random access for cheap insertion; arrays trade insertion for random access. The joke is to bolt an array of pointers onto the list to recover fast reads, which quietly reintroduces the array's costs: the index must be rebuilt after every structural change. You end up with an array whose elements happen to live in nodes.",
        invariants: [
            "The index has one pointer per list node, in list order.",
            "Following the index gives exactly the same sequence as following next pointers.",
            "Any insert or delete invalidates the old index until it is rebuilt.",
        ],
        correctness:
            "The index is built by walking the list from the head, so entry i points to the i-th node. A read through the index therefore returns the same value as an i-step walk, and insertion preserves the list order by splicing next pointers. Rebuilding after insertion restores the invariant. The final frame compares the index readout with the expected plain array and they match.",
        complexityRationale:
            "Walking is O(i) for position i, and the indexed read is O(1). Insertion itself is O(i) to find the position, but rebuilding the index scans all n nodes, so the operation is O(n). Space doubles from O(n) nodes to O(n) nodes plus O(n) pointers, which is exactly the array you tried to avoid.",
        uses: [
            "A concrete illustration of space-time tradeoffs",
            "Teaching why arrays beat lists for random access",
            "Recognizing the anti-pattern of adding an index to every structure",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 10",
            "Okasaki, Purely Functional Data Structures, on random-access lists",
        ],
        workedExample:
            "With values 10, 20, 30, 40, 50, reading index 3 walks three next pointers to 40. After building the index, pointer @3 returns 40 in one step. Inserting 25 at position 2 changes the list to 10, 20, 25, 30, 40, 50 and forces the index to be rebuilt from six nodes.",
    },
};

export default module;
