/**
 * spatial-join.ts - Spatial Join by Plane Sweep
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A spatial join pairs every rectangle of relation R with every rectangle of
 * relation S whose interiors intersect. Comparing all pairs is quadratic, so
 * the plane sweep sorts every rectangle by its left edge and moves a vertical
 * line to the right. A rectangle is active while the line lies inside its
 * x-interval. When a rectangle starts, only the active rectangles of the other
 * relation can possibly overlap it in x, so only those are compared on y.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + k) for n rectangles and k candidate comparisons
 *   Space: O(n) for the event list and the active set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the rectangles of R, row 1 those of S, labeled with bounds.
 *   - Row 2 holds the pairs emitted so far.
 *   - The current rectangle is YELLOW (comparing); active ones are PINK
 *     (highlight); emitted pairs are GREEN (sorted).
 *   - meta carries the sweep position, the active set, and the output pairs.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A pair is emitted only when both x and y intervals overlap.
 *   - Every intersecting cross-relation pair is emitted exactly once.
 *   - A rectangle leaves the active set when the sweep passes its right edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

interface Task {
    r: Rect[];
    s: Rect[];
}

const DEFAULT_TASK: Task = {
    r: [
        { x: 0, y: 0, w: 3, h: 2 },
        { x: 2, y: 1, w: 2, h: 2 },
        { x: 5, y: 0, w: 2, h: 3 },
    ],
    s: [
        { x: 1, y: 1, w: 2, h: 2 },
        { x: 4, y: 2, w: 3, h: 2 },
        { x: 0, y: 0, w: 1, h: 1 },
        { x: 6, y: 1, w: 2, h: 2 },
    ],
};

function cloneDefaults(): Task {
    return {
        r: DEFAULT_TASK.r.map((rect) => ({ ...rect })),
        s: DEFAULT_TASK.s.map((rect) => ({ ...rect })),
    };
}

function parseRects(value: unknown): Rect[] {
    if (!Array.isArray(value)) return [];
    const rects: Rect[] = [];
    for (const entry of value as Array<Partial<Rect>>) {
        const x = Number(entry.x);
        const y = Number(entry.y);
        const w = Number(entry.w);
        const h = Number(entry.h);
        if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) rects.push({ x, y, w, h });
    }
    return rects.slice(0, 10);
}

function normalize(input: unknown): Task {
    const task = (input as { r?: unknown; s?: unknown } | null) ?? {};
    const r = parseRects(task.r);
    const s = parseRects(task.s);
    return r.length > 0 && s.length > 0 ? { r, s } : cloneDefaults();
}

function overlaps(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

interface Event {
    rect: Rect;
    relation: "R" | "S";
    index: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { r, s } = normalize(input);
    const events: Event[] = [
        ...r.map((rect, index) => ({ rect, relation: "R" as const, index })),
        ...s.map((rect, index) => ({ rect, relation: "S" as const, index })),
    ].sort(
        (a, b) =>
            a.rect.x - b.rect.x ||
            (a.relation === b.relation ? a.index - b.index : a.relation === "R" ? -1 : 1),
    );
    const active: Event[] = [];
    const pairs: string[] = [];
    let current: Event | null = null;
    let sweep = 0;
    let step = 0;

    const label = (event: Event): string =>
        `${event.relation}${event.index}[${event.rect.x},${event.rect.y},${event.rect.w}x${event.rect.h}]`;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const rows: Array<["R" | "S", Rect[]]> = [
            ["R", r],
            ["S", s],
        ];
        rows.forEach(([relation, rects], row) => {
            rects.forEach((rect, index) => {
                const isActive = active.some(
                    (event) => event.relation === relation && event.index === index,
                );
                const isCurrent = current?.relation === relation && current.index === index;
                const state: EntityState = isCurrent
                    ? "comparing"
                    : isActive
                      ? "highlight"
                      : "idle";
                entities.push({
                    id: `${relation}-${index}`,
                    type: "cell",
                    label: label({ rect, relation, index }),
                    value: index,
                    state,
                    x: rect.x,
                    y: rect.y,
                    width: rect.w,
                    height: rect.h,
                    metadata: {
                        row,
                        col: index,
                        relation,
                        x: rect.x,
                        y: rect.y,
                        w: rect.w,
                        h: rect.h,
                    },
                });
            });
        });
        pairs.forEach((pair, index) => {
            entities.push({
                id: `pair-${index}`,
                type: "cell",
                label: pair,
                value: index,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                sweep,
                active: active.map(label),
                pairs: [...pairs],
                ...extra,
            },
        };
    };

    yield frame(`Read ${r.length} rectangle(s) in R and ${s.length} in S.`, 0);
    yield frame(`Sort by left edge: ${events.map(label).join(", ")}.`, 1);

    for (const event of events) {
        current = event;
        sweep = event.rect.x;
        yield frame(`Sweep line reaches x = ${sweep} for ${label(event)}.`, 2);

        const expired = active.filter((other) => other.rect.x + other.rect.w <= sweep);
        for (const other of expired) {
            const position = active.indexOf(other);
            if (position >= 0) active.splice(position, 1);
        }
        if (expired.length > 0) {
            yield frame(
                `Drop expired rectangle(s) ${expired.map(label).join(", ")} from the active set.`,
                3,
            );
        }

        for (const other of active.filter((candidate) => candidate.relation !== event.relation)) {
            yield frame(`Compare ${label(event)} with active ${label(other)}.`, 4);
            if (overlaps(event.rect, other.rect)) {
                const pair =
                    event.relation === "R"
                        ? `R${event.index}-S${other.index}`
                        : `R${other.index}-S${event.index}`;
                if (!pairs.includes(pair)) pairs.push(pair);
                yield frame(`Intervals overlap in x and y; emit ${pair}.`, 5);
            }
        }

        active.push(event);
        yield frame(`Insert ${label(event)} into the active set.`, 2);
    }

    current = null;
    yield frame(`Done: ${pairs.length} intersecting pair(s): ${pairs.join(", ")}.`, 6, {
        pairCount: pairs.length,
    });
}

const module: AlgorithmModule = {
    id: "spatial-join",
    name: "Spatial Join",
    category: "databases",
    complexity: { time: "O(n log n + k)", space: "O(n)" },
    defaultInput: cloneDefaults(),
    visualType: "grid",
    run,
    pseudocode: [
        "read relations R and S of axis-aligned rectangles",
        "tag each rectangle with its relation and sort all by left x",
        "sweep left to right with an active set, inserting each rectangle as it starts",
        "before the current rectangle, drop active rectangles whose right edge is at or left of the sweep line",
        "for the current rectangle, compare against each active rectangle of the other relation",
        "if the x and y intervals overlap, emit the pair",
        "done: the emitted pairs are exactly the intersecting cross-relation pairs",
    ],
    education: {
        intuition:
            "Two rectangles can only intersect if their x-intervals intersect and their y-intervals intersect. Sorting by the left edge and sweeping means that, at any moment, the only rectangles that can still share x with the current one are the active ones. Filtering the active set to the other relation leaves a handful of y checks instead of all pairs.",
        invariants: [
            "Every active rectangle satisfies start <= sweep < end on x.",
            "A rectangle is removed exactly when its right edge is reached.",
            "Every emitted pair overlaps in both x and y.",
            "Each intersecting pair is emitted once, when its later left edge is processed.",
        ],
        correctness:
            "Consider an intersecting pair (a from R, b from S) with a.x <= b.x. When b is processed, a has started and has not expired, because a.x <= b.x < a.x + a.w follows from the x-overlap. So a is active and the comparison happens. Conversely a pair is emitted only after the explicit x and y overlap test, so no false pair is produced. The deduplication guard keeps the output unique even if a rectangle is compared more than once.",
        complexityRationale:
            "Sorting n events takes O(n log n). Each rectangle is inserted once and removed once, and each active comparison is charged to a pair that shares an x-interval. The number k of such candidate comparisons bounds the sweep work, so the total is O(n log n + k). The event array and active set hold O(n) entries.",
        uses: [
            "Joining points, polygons, or bounding boxes in a geographic database",
            "Broad-phase collision detection in physics engines",
            "Finding intersecting regions in a map layer",
            "Filtering candidate pairs before an exact geometric predicate",
        ],
        references: [
            "J. O'Rourke, Computational Geometry in C, Chapter 7",
            "M. F. Mokbel, M. Zhou, W. G. Aref, Hash-merge join: a non-blocking join algorithm for producing fast and early join results, ICDE 2004",
            "E. Jacox and H. Samet, Spatial join techniques, ACM Transactions on Database Systems 32 (2007)",
        ],
        workedExample:
            "R0 = [0,0,3x2] and S0 = [1,1,2x2] share x from 1 to 3 and y from 1 to 2, so they join. R1 = [2,1,2x2] and S1 = [4,2,3x2] share y but their x-intervals touch only at 4, which is not a positive overlap, so they do not join. The default data yields five pairs.",
    },
};

export default module;
