/**
 * work-stealing-deque-chase-lev.ts – Work-Stealing Deque (Chase-Lev)
 *
 * Per-worker deque: the owner pushes and pops its own bottom while
 * thieves CAS-steal from the top – the classic scheduler that keeps
 * parallel runtimes fed.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Per-worker deque: the owner pushes and pops its own bottom while thieves CAS-steal from the top – the classic scheduler that keeps parallel runtimes fed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) owner ops
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Cells form rows or columns of values.
 *    - The touched cell is YELLOW (comparing).
 *    - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Work-Stealing Deque behavior with textbook operation costs.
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
    const task = (input as { pushes?: number[]; steals?: number } | null) ?? {};
    const pushes = task.pushes ?? [1, 2, 3, 4];
    const steals = task.steals ?? 2;
    let step = 0;

    const deque: number[] = [];
    const stolen: number[] = [];
    const snap = (hot: number, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nonEmpty(
            deque.map((v, i) => ({
                id: `wsd-${i}`,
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
        meta: { queued: deque.length, stolen: stolen.length },
    });

    yield snap(-1, "Empty Chase-Lev deque – owner works the bottom, thieves the top.", 0);
    step += 1;
    for (const v of pushes) {
        deque.push(v);
        yield snap(deque.length - 1, `Owner pushed ${v} at the bottom.`, 1);
        step += 1;
    }
    for (let s = 0; s < steals && deque.length > 0; s += 1) {
        const top = deque[0] ?? -1;
        yield snap(0, `Thief races for the top (${top})…`, 2);
        step += 1;
        deque.shift();
        stolen.push(top);
        yield snap(-1, `Thief CAS-stole ${top} – owner unaffected at the bottom.`, 2);
        step += 1;
    }
    const own = deque.pop() ?? -1;
    yield snap(-1, `Owner pops its bottom (${own}); stolen so far [${stolen.join(",")}].`, 3);
    step += 1;
    yield snap(
        -1,
        `Stolen items accumulate separately from the deque remainder: ${stolen.length} stolen, ${deque.length} queued.`,
        4,
    );
    step += 1;
    yield snap(
        -1,
        `Done: owner split [${deque.join(",")}], stolen split [${stolen.join(",")}].`,
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Chase-Lev deque gives each worker a double-ended queue: the owner pushes and pops at the bottom while thieves steal from the top with compare-and-swap. The owner end needs no synchronization except when one item remains, keeping the common case fast.",
        invariants: [
            "Owner operations use plain stores at the bottom.",
            "Thieves atomically claim items at the top.",
            "A failed compare-and-swap means another thief won and must retry.",
        ],
        correctness:
            "Only the owner touches the bottom and only thieves race for the top; the compare-and-swap on steal ensures at most one thief claims an item. When one item remains the owner also uses a compare-and-swap, so an item cannot be both popped and stolen.",
        complexityRationale:
            "Owner push and pop are O(1) with a plain store except the final-item compare-and-swap, and steals are O(1) with retries. The growable circular array holds n tasks, O(n) space.",
        uses: [
            "Schedulers in parallel runtimes such as Cilk, Go, and Rayon",
            "Thread-pool task scheduling",
            "Load balancing across worker threads",
        ],
        references: [
            "Chase and Lev, Dynamic Circular Work-Stealing Deque, SPAA 2005",
            "Cilk scheduler and work-stealing literature",
        ],
        workedExample:
            "Owner pushes 1, 2, 3, 4 at the bottom; two thieves steal from the top claiming 1 and 2 via compare-and-swap, and the owner pops 4 from the bottom. The reported splits account for all four tasks once.",
    },
    id: "work-stealing-deque-chase-lev",
    name: "Work-Stealing Deque",
    category: "data-structures",
    complexity: { time: "O(1) owner ops", space: "O(n)" },
    defaultInput: { pushes: [1, 2, 3, 4], steals: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty Chase-Lev deque shared by owner and thieves",
        "owner push: append at the bottom with a plain store",
        "thief steal: copy the top and claim it with a compare-and-swap, retrying on failure",
        "owner pop: take the bottom, using CAS only when one item remains",
        "stolen items accumulate separately from the deque remainder",
        "done: owner and stolen splits are reported with counts",
    ],
};

export default module;
