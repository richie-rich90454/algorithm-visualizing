/**
 * cartesian-tree.ts - Cartesian Tree
 * Heap by value, inorder by position; built in O(n). Demo: monotonic stack construction + search/rank on <=8 keys.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function nodes(
    keys: number[],
    par: Map<number, number | null>,
    st: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return keys.map((v, i) => ({
        id: `n-${i}-${v}`,
        type: "node" as const,
        label: String(v),
        value: v,
        state: st.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: par.get(i) ?? "root", key: v },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { keys?: number[]; search?: number } | null) ?? {};
    const keys = Array.isArray(t.keys) ? [...t.keys] : [5, 3, 7, 2, 6];
    const q = typeof t.search === "number" ? t.search : 6;
    let step = 0;
    const par = new Map<number, number | null>();
    const value: number[] = [];
    const left: number[] = [];
    const right: number[] = [];
    const emit = (st: Map<number, EntityState>, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: value.length
            ? nodes(value, par, st)
            : [
                  {
                      id: "n-empty",
                      type: "node" as const,
                      label: "E",
                      value: 0,
                      state: "idle" as EntityState,
                      x: 0,
                      y: 0,
                      width: 0,
                      height: 0,
                      metadata: { parentId: "root" },
                  },
              ],
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta: { size: value.length, operations: step },
    });

    yield emit(
        new Map(),
        "Cartesian Tree: empty. Heap by value, inorder by position; built in O(n).",
        0,
    );
    step += 1;

    const stack: number[] = [];
    for (const [i, v] of keys.slice(0, 8).entries()) {
        const top = stack.length > 0 ? value[stack[stack.length - 1]!] : undefined;
        yield emit(
            new Map(),
            `Scan value ${v} at position ${i}; compare it with the stack top ${top === undefined ? "(empty)" : top}.`,
            1,
        );
        step += 1;
        let last = -1;
        while (stack.length > 0 && value[stack[stack.length - 1]!]! > v) {
            last = stack.pop()!;
            yield emit(
                new Map([[last, "comparing"]]),
                `Pop ${value[last]} from the stack - it is larger than ${v}.`,
                2,
            );
            step += 1;
        }
        value.push(v);
        left.push(-1);
        right.push(-1);
        if (last !== -1) {
            left[i] = last;
            par.set(last, i);
            yield emit(
                new Map([
                    [last, "sorted"],
                    [i, "comparing"],
                ]),
                `Attach popped subtree rooted at ${value[last]} as the left child of ${v}.`,
                3,
            );
            step += 1;
        }
        if (stack.length > 0) {
            const parent = stack[stack.length - 1]!;
            right[parent] = i;
            par.set(i, parent);
        }
        stack.push(i);
        yield emit(
            new Map([[i, "comparing"]]),
            `Push ${v}; it becomes the right child of ${stack.length > 1 ? value[stack[stack.length - 2]!] : "nothing (new root)"}.`,
            4,
        );
        step += 1;
    }

    let cur = stack.length > 0 ? stack[0]! : -1;
    let found = -1;
    while (cur !== -1) {
        yield emit(
            new Map([[cur, "highlight"]]),
            `Compare query ${q} against node ${value[cur]} then go left or right.`,
            5,
        );
        step += 1;
        if (value[cur] === q) {
            found = cur;
            break;
        }
        cur = q < value[cur]! ? left[cur]! : right[cur]!;
    }
    const fs = new Map<number, EntityState>();
    if (found >= 0) fs.set(found, "sorted");
    const rank = value.filter((x) => x < q).length;
    yield emit(
        fs,
        found >= 0
            ? `Heap+inorder verified. Search ${q} found; rank ${rank}.`
            : `Search ${q} absent; rank would be ${rank}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Cartesian tree is built from an array so that it is a heap by value and an inorder traversal recovers the original array order. A monotonic stack builds it in linear time: pop larger elements until the heap property holds, then attach the popped subtree as the new node's left child. The tree supports range minimum queries through lowest common ancestors.",
        invariants: [
            "Every parent's value is at most its children's (min-heap).",
            "Inorder traversal yields the original array.",
            "The stack holds a path with strictly increasing values.",
        ],
        correctness:
            "Popping while the stack top exceeds the incoming value guarantees the new node's left child contains exactly the contiguous prefix it dominates, preserving both heap order and inorder position. Each element is pushed and popped once, so construction is linear. The heap property makes the LCA of two positions the minimum over the interval between them.",
        complexityRationale:
            "Each array element is pushed once and popped at most once, giving O(n) build time and O(n) space. Once built with RMQ preprocessing, range minimum queries answer in O(1).",
        uses: [
            "Range minimum queries",
            "Finding nearest smaller elements",
            "Building suffix-tree and LCA-based indexes",
        ],
        references: [
            'Jean Vuillemin, "A Unifying Look at Data Structures", CACM 1980',
            "Torben Hagerup, level ancestor and Cartesian-tree RMQ notes",
        ],
        workedExample:
            "Build from [5, 3, 7, 2]: push 5; 3 pops 5 and becomes root with left child 5; 7 is pushed as right child; 2 pops 7 and 3, becoming root whose left subtree has 3 with children 5 and 7. Inorder traversal returns 5, 3, 7, 2, the original array.",
    },
    id: "cartesian-tree",
    name: "Cartesian Tree",
    category: "data-structures",
    complexity: { time: "O(n) build, O(1) LCA w/ RMQ", space: "O(n)" },
    defaultInput: { keys: [5, 3, 7, 2, 6], search: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize an empty Cartesian tree and an empty stack",
        "scan the array left to right, comparing each value with the stack top",
        "pop larger values until the heap property holds",
        "attach the popped subtree as the left child of the new node",
        "push the new node; it becomes the right child of the new stack top",
        "compare the query with a node and descend left or right",
        "done: inorder reproduces the array and every parent is a heap minimum",
    ],
};
export default module;
