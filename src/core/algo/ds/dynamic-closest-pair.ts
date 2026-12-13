/**
 * dynamic-closest-pair.ts - Dynamic Closest Pair (lazy heap)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Points arrive and leave over time and after every update we want the pair
 * of live points with the smallest Euclidean distance. Recomputing all pairs
 * after each change is wasteful, so this module keeps a min-heap of every pair
 * distance it has ever seen. A heap entry is valid only while both of its
 * points are still live with the same coordinates. Popping stale entries from
 * the top is enough: every live pair was pushed when its later endpoint was
 * inserted, so the first valid entry is the true closest pair.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert: O(n log n) pushes, O(log n) each
 *   Delete: O(log n) amortized pruning
 *   Query:  O(1) after pruning
 *   Space:  O(n^2) heap entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Live points are nodes placed at their real coordinates.
 *   - The closest pair is joined by an edge and colored GREEN (sorted).
 *   - The point just inserted is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Lazy deletion keeps the invariant without a decrease-key operation.
 *   - The heap never returns a pair whose points have left the set.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

interface PairEntry {
    d: number;
    a: string;
    b: string;
    ax: number;
    ay: number;
    bx: number;
    by: number;
}

type Op = ["insert" | "delete", string, number?, number?];

/** Round to two decimals so frame output is stable across runs. */
const round = (value: number): number => Math.round(value * 100) / 100;

const distance = (p: Point, q: Point): number => round(Math.hypot(p.x - q.x, p.y - q.y));

/** A tiny binary min-heap keyed by pair distance. */
class PairHeap {
    private items: PairEntry[] = [];

    push(entry: PairEntry): void {
        this.items.push(entry);
        let i = this.items.length - 1;
        while (i > 0) {
            const parent = Math.floor((i - 1) / 2);
            const parentItem = this.items[parent];
            const current = this.items[i];
            if (!parentItem || !current || parentItem.d <= current.d) {
                break;
            }
            this.items[i] = parentItem;
            this.items[parent] = current;
            i = parent;
        }
    }

    pop(): PairEntry | undefined {
        const top = this.items[0];
        const last = this.items.pop();
        if (last === undefined) {
            return top;
        }
        if (this.items.length > 0) {
            this.items[0] = last;
            let i = 0;
            for (;;) {
                const left = 2 * i + 1;
                const right = 2 * i + 2;
                let smallest = i;
                const leftItem = this.items[left];
                const rightItem = this.items[right];
                const current = this.items[i];
                if (leftItem && current && leftItem.d < current.d) {
                    smallest = left;
                }
                const smallestItem = this.items[smallest];
                if (rightItem && smallestItem && rightItem.d < smallestItem.d) {
                    smallest = right;
                }
                if (smallest === i) {
                    break;
                }
                const smallestVal = this.items[smallest];
                const iVal = this.items[i];
                if (smallestVal && iVal) {
                    this.items[i] = smallestVal;
                    this.items[smallest] = iVal;
                }
                i = smallest;
            }
        }
        return top;
    }

    get size(): number {
        return this.items.length;
    }
}

/**
 * The dynamic closest pair generator.
 *
 * @param input `{ points, operations }` with `[id, x, y]` points and
 *        `[action, id, x?, y?]` operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { points?: Array<[string, number, number]>; operations?: Op[] } | null) ?? {};
    const initialPoints: Array<[string, number, number]> = task.points ?? [
        ["p1", 0, 0],
        ["p2", 3, 4],
        ["p3", 1, 1],
        ["p4", 2, 0],
    ];
    const operations: Op[] = task.operations ?? [
        ["insert", "p5", 5, 5],
        ["delete", "p1"],
        ["insert", "p6", 4, 4],
        ["delete", "p2"],
        ["insert", "p7", 0, 5],
    ];

    const alive = new Map<string, Point>();
    const heap = new PairHeap();
    let step = 0;
    let opIndex = -1;

    const closest = (): PairEntry | undefined => {
        for (;;) {
            const top = heap.pop();
            if (!top) {
                return undefined;
            }
            const a = alive.get(top.a);
            const b = alive.get(top.b);
            if (
                a &&
                b &&
                a.x === top.ax &&
                a.y === top.ay &&
                b.x === top.bx &&
                b.y === top.by
            ) {
                heap.push(top);
                return top;
            }
        }
    };

    const makeFrame = (description: string, line: number, inserted = ""): VisualFrame => {
        const best = closest();
        const inBest = new Set(best ? [best.a, best.b] : []);
        const entities: VisualEntity[] = [...alive.entries()].map(([id, point]) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: id === inserted ? "active" : inBest.has(id) ? "sorted" : "unvisited",
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: { x: point.x, y: point.y },
        }));
        const edges: VisualEdge[] = best
            ? [
                  {
                      id: `closest-${best.a}-${best.b}`,
                      sourceId: `node-${best.a}`,
                      targetId: `node-${best.b}`,
                      label: best.d.toFixed(2),
                      state: "path",
                      directed: false,
                  },
              ]
            : [];
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                size: alive.size,
                closest: best ? best.d : -1,
                heapSize: heap.size,
                op: opIndex,
            },
        };
    };

    yield makeFrame("Start with an empty point set and an empty pair heap.", 0);

    for (const [id, x, y] of initialPoints) {
        alive.set(id, { x, y });
        for (const [other, point] of alive) {
            if (other !== id) {
                const self = alive.get(id);
                if (self) {
                    heap.push({
                        d: distance(self, point),
                        a: id,
                        b: other,
                        ax: self.x,
                        ay: self.y,
                        bx: point.x,
                        by: point.y,
                    });
                }
            }
        }
        step += 1;
        yield makeFrame(`Insert initial point ${id} at (${x}, ${y}).`, 1, id);
    }

    for (let index = 0; index < operations.length; index += 1) {
        opIndex = index;
        const op = operations[index];
        if (!op) {
            continue;
        }
        const [action, id, x, y] = op;

        step += 1;
        yield makeFrame(`Operation ${index + 1}: ${action} ${id}.`, 2);

        if (action === "insert") {
            alive.set(id, { x: x ?? 0, y: y ?? 0 });
            const self = alive.get(id);
            for (const [other, point] of alive) {
                if (other !== id && self) {
                    heap.push({
                        d: distance(self, point),
                        a: id,
                        b: other,
                        ax: self.x,
                        ay: self.y,
                        bx: point.x,
                        by: point.y,
                    });
                }
            }
            step += 1;
            yield makeFrame(`Inserted ${id}; pushed its distance to every live point.`, 3, id);
        } else {
            alive.delete(id);
            step += 1;
            yield makeFrame(`Deleted ${id}; its heap entries are now stale.`, 4);
        }

        step += 1;
        yield makeFrame(`Prune stale entries until the heap top is a live pair.`, 5);

        step += 1;
        yield makeFrame(
            alive.size < 2
                ? "Fewer than two live points: there is no closest pair."
                : `Closest live pair is ${closest()?.a}-${closest()?.b} at distance ${closest()?.d}.`,
            6,
        );
    }

    opIndex = -1;
    step += 1;
    yield makeFrame(
        alive.size < 2
            ? "Done: fewer than two points remain."
            : `Done: closest pair is ${closest()?.a}-${closest()?.b} at distance ${closest()?.d}.`,
        7,
    );
}

/** The dynamic closest pair module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Deletion is the hard part of a dynamic closest pair: a pair that was closest can vanish, and the replacement might be any other pair. Instead of searching for it, remember every pair ever created in a heap. Entries for deleted points are simply ignored when they reach the top, so the heap always surfaces the best pair that still exists.",
        invariants: [
            "Every pair of live points has at least one entry in the heap.",
            "Stale entries are never returned: an entry is accepted only if both points are live at the recorded coordinates.",
            "The heap top after pruning is a minimum-distance live pair.",
        ],
        correctness:
            "When the second point of a live pair is inserted, the distance to the first is pushed, so every live pair is represented in the heap. The heap orders entries by distance, and pruning removes only entries whose points are gone or moved. Therefore the first surviving entry is the minimum over all live pairs. Deleting a point cannot create a new closer pair, so lazy pruning suffices.",
        complexityRationale:
            "An insertion compares the new point with every live point and pushes each distance, O(n) pushes at O(log n) each. A deletion performs no work up front; stale entries are popped once, so their total cost over the run is O(n^2 log n). The heap stores O(n^2) entries and the point map O(n).",
        uses: [
            "Collision detection for moving object sets",
            "Clustering and nearest-neighbor maintenance",
            "Incremental geometric data structures",
        ],
        references: [
            "Preparata and Shamos, Computational Geometry: An Introduction, 1985",
            "Golin, Raman, Schwarz, and Smid, Simple Randomized Algorithms for Closest Pair and Related Problems, 1993",
        ],
        workedExample:
            "With p1=(0,0), p2=(3,4), p3=(1,1), p4=(2,0) the closest pair is p1-p3 at distance 1.41. Inserting p5=(5,5) adds four distances but does not beat it. Deleting p1 invalidates every entry containing p1; after pruning, p3-p4 at distance 1.41 is the best survivor.",
    },
    id: "dynamic-closest-pair",
    name: "Dynamic Closest Pair",
    category: "data-structures",
    complexity: { time: "O(n log n) insert, O(log n) amortized delete", space: "O(n²)" },
    defaultInput: {
        points: [
            ["p1", 0, 0],
            ["p2", 3, 4],
            ["p3", 1, 1],
            ["p4", 2, 0],
        ],
        operations: [
            ["insert", "p5", 5, 5],
            ["delete", "p1"],
            ["insert", "p6", 4, 4],
            ["delete", "p2"],
            ["insert", "p7", 0, 5],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize an empty point set and an empty pair heap",
        "insert each initial point, pushing distances to every live point",
        "for each operation in the log:",
        "  if insert: add the point and push distances to all live points",
        "  if delete: remove the point from the live set",
        "  discard heap entries whose points are gone or moved",
        "  the heap top is the closest live pair",
        "done: report the closest pair and its distance",
    ],
};

export default module;
