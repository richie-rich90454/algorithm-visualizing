/**
 * finger-tree.ts – Finger Tree
 *
 * Deque digits hang around a monoidal spine: pushes touch only the
 * outer digits, while split and concat recurse down the measured
 * middle. Here annotated with sums.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const nonEmpty = (list: VisualEntity[]): VisualEntity[] =>
    list.length > 0
        ? list
        : [
              {
                  id: "empty-note",
                  type: "cell" as const,
                  label: "(empty)",
                  value: 0,
                  state: "idle" as EntityState,
                  x: 0,
                  y: 0,
                  width: 0,
                  height: 0,
                  metadata: { row: 0, col: 0 },
              },
          ];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pushes?: number[]; splitAt?: number } | null) ?? {};
    const pushes = task.pushes ?? [1, 2, 3, 4, 5];
    const splitAt = task.splitAt ?? 2;
    let step = 0;

    let left: number[] = [];
    let middle: number[][] = [];
    let right: number[] = [];
    const content = (): number[] => [...left, ...middle.flat(), ...right];
    const total = (): number => content().reduce((a, b) => a + b, 0);
    const snap = (hot: number, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nonEmpty(
            content().map((v, i) => ({
                id: `ft-${i}`,
                type: "cell" as const,
                label: String(v),
                value: v,
                state: (i === hot ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: i },
            })),
        ),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: { left: left.length, middle: middle.length, right: right.length, sum: total() },
    });

    yield snap(-1, "Empty finger tree – digits plus measured spine.", 0);
    step += 1;
    for (const v of pushes) {
        right.push(v);
        yield snap(content().length - 1, `Push ${v} onto the right digit in O(1).`, 1);
        step += 1;
        if (right.length > 4) {
            const moved = right.splice(0, 2);
            middle.push(moved);
            yield snap(
                content().length - 1,
                `Digit overflow: split the full digit and push [${moved.join(", ")}] to the deeper spine level.`,
                3,
            );
            step += 1;
        }
    }
    const all = content();
    const leftPart = all.slice(0, splitAt);
    const rightPart = all.slice(splitAt);
    left = leftPart.slice(0, 4);
    middle = [];
    right = rightPart.slice(-4);
    const midFlat = [
        ...leftPart.slice(4),
        ...rightPart.slice(0, Math.max(0, rightPart.length - 4)),
    ];
    for (let i = 0; i < midFlat.length; i += 2) {
        middle.push(midFlat.slice(i, i + 2));
    }
    yield snap(
        splitAt,
        `Split at ${splitAt}: left sums ${leftPart.reduce((a, b) => a + b, 0)}, right sums ${rightPart.reduce((a, b) => a + b, 0)}.`,
        2,
    );
    step += 1;
    const target = splitAt;
    yield snap(
        content().indexOf(target),
        `Search for ${target} by unwinding digits from outermost inward: ${content().includes(target) ? `found at index ${content().indexOf(target)}` : "absent"}.`,
        4,
    );
    step += 1;
    yield snap(-1, `Count elements across all levels: ${content().length}.`, 5);
    step += 1;
    yield snap(-1, `Done: finger tree holds [${content().join(", ")}]; sum ${total()}.`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A finger tree is a persistent sequence with small digits at the two ends and a recursive measured spine in the middle. Pushes and pops touch only the outer digits, so they are constant time, while splits and concatenations recurse down the measured middle. Annotating nodes with a monoid such as size or sum supports fast search.",
        invariants: [
            "Each digit holds between one and four elements.",
            "Each spine node stores the aggregate measure of its subtree.",
            "The concatenation of digits and spine yields the full sequence in order.",
        ],
        correctness:
            "Pushing onto a digit preserves order and only overflows when the digit is full, in which case part of it is pushed into the spine. The stored measures let a search decide which branch contains a target by comparing prefix aggregates. Rebuilding after a split keeps the sequence and its measures consistent.",
        complexityRationale:
            "End operations are amortized O(1) because they touch outer digits, and split or concat recurse through O(log n) spine levels. Persistent structure shares nodes, using O(n) space per version plus O(log n) new nodes.",
        uses: [
            "Functional sequences and deques",
            "Priority search queues",
            "Text editors and persistent vector-like structures",
        ],
        references: [
            'Ralf Hinze and Ross Paterson, "Finger Trees: A Simple General-Purpose Data Structure", JFP 2006',
            "Chris Okasaki, Purely Functional Data Structures, Chapter 9",
        ],
        workedExample:
            "Push 1, 2, 3, 4, 5 onto an empty finger tree: the right digit fills to four, so pushing 5 spills a group into the spine and leaves a smaller right digit. Splitting at position 2 searches the spine using prefix sums and returns [1, 2] and [3, 4, 5].",
    },
    id: "finger-tree",
    name: "Finger Tree",
    category: "data-structures",
    complexity: { time: "O(1) ends, O(log n) split", space: "O(n)" },
    defaultInput: { pushes: [1, 2, 3, 4, 5], splitAt: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty finger tree with empty digits",
        "push value onto front digit in O(1)",
        "compare digit size against overflow threshold",
        "split full digit and push middle to deeper level",
        "search by unwinding digits from outermost inward",
        "count elements across all levels",
        "done: finger tree holds sequence with access answer",
    ],
};

export default module;
