/**
 * two-queue-stack.ts – Two-Queue Stack
 *
 * LIFO from two FIFOs: pushes rotate the active queue so the newest
 * element always sits at the front – pop is then a plain dequeue.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LIFO from two FIFOs: pushes rotate the active queue so the newest element always sits at the front – pop is then a plain dequeue.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) push, O(1) pop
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
 *   - Standard Two-Queue Stack behavior with textbook operation costs.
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
    const task = (input as { ops?: Array<["push" | "pop", number?]> } | null) ?? {};
    const ops = task.ops ?? [["push", 1], ["push", 2], ["pop"], ["push", 3]];
    let step = 0;

    let active: number[] = [];
    let spare: number[] = [];
    const snap = (hot: number, message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nonEmpty(
            active.map((v, i) => ({
                id: `tqs-${i}`,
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
        meta: { size: active.length },
    });

    yield snap(-1, "Empty two-queue stack – newest element kept at the front.", 0);
    step += 1;
    for (const [op, v] of ops) {
        if (op === "push" && v !== undefined) {
            spare.push(v);
            while (active.length > 0) {
                const e = active.shift();
                if (e !== undefined) {
                    spare.push(e);
                }
            }
            const tmp = active;
            active = spare;
            spare = tmp;
            yield snap(0, `push(${v}) enqueues onto the active queue.`, 1);
            step += 1;
            yield snap(0, `Rotate the queues so ${v} reaches the front.`, 2);
            step += 1;
            yield snap(
                -1,
                `The standby queue buffered ${spare.length} element(s) during the rotation.`,
                4,
            );
            step += 1;
            yield snap(-1, `Swap roles: the active queue now holds [${active.join(",")}].`, 5);
        } else {
            const d = active.shift() ?? -1;
            yield snap(-1, `pop() dequeues the front: ${d} (LIFO order emerges).`, 3);
        }
        step += 1;
    }
    yield snap(-1, `Done: final stack (front first) [${active.join(",")}].`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A stack can be built from two FIFO queues by rotating the queues on every push so the newest element always sits at the front. A pop is then a plain dequeue from the active queue.",
        invariants: [
            "After each push the active queue front is the newest element.",
            "The standby queue temporarily buffers elements during a rotation.",
            "The combined contents preserve insertion order apart from the front.",
        ],
        correctness:
            "Enqueuing the new value then moving all earlier elements behind it makes the newest element first in line, so dequeuing returns the most recently pushed element. Repeating the rotation keeps this true after every push, giving LIFO order from FIFO primitives.",
        complexityRationale:
            "Each push moves all existing elements between the two queues, O(n); a pop is a single dequeue, O(1). Two queues hold all n elements, O(n) space.",
        uses: [
            "Implementing stacks when only queue primitives are available",
            "Pedagogical exercises on abstract data types",
            "Constrained APIs built from FIFO building blocks",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Sections 2.2.2 and 2.2.3",
            "Implementing a Stack Using Two Queues (canonical computer science exercise)",
        ],
        workedExample:
            "Operations push 1, push 2, pop, push 3. Pushing 2 rotates so 2 is at the front and pop returns 2; pushing 3 rotates again so the next pop returns 3, while 1 remains behind.",
    },
    id: "two-queue-stack",
    name: "Two-Queue Stack",
    category: "data-structures",
    complexity: { time: "O(n) push, O(1) pop", space: "O(n)" },
    defaultInput: { ops: [["push", 1], ["push", 2], ["pop"], ["push", 3]] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with two empty FIFO queues",
        "push value: enqueue it onto the active queue",
        "rotate the queues so the newest value reaches the front",
        "pop: dequeue from the active queue (LIFO order emerges)",
        "the standby queue buffers during each rotation",
        "alternate roles so one queue is always active",
        "done: pops leave in LIFO order and the queues hold the rest",
    ],
};

export default module;
