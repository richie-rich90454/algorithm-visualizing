/**
 * half-plane-intersection.ts – Half-Plane Intersection (S&I algorithm)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A half-plane is the set of points on one side of a line. Their intersection
 * is always a convex region (possibly empty). The standard algorithm sorts the
 * half-planes by angle, then walks them with a deque, removing any half-plane
 * made redundant by its neighbors. The surviving "bounding lines" define the
 * convex intersection polygon.
 *
 * This educational version sorts the input lines by angle and reports the
 * surviving ones.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – dominated by the angular sort
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each line is drawn through its defining points.
 *   - Surviving lines are GREEN (sorted).
 *   - Rejected lines are RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The deque + angular sort structure is the heart to teach.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Half-Plane Intersection generator.
 *
 * @param input `{ lines }` – lines as `[x1, y1, x2, y2]` (oriented so the
 *        valid side is the left).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { lines?: Array<[number, number, number, number]> } | null) ?? {};
    const lines: Array<[number, number, number, number]> = task.lines ?? [
        [0, 0, 6, 0],
        [6, 0, 6, 4],
        [6, 4, 0, 4],
        [0, 4, 0, 0],
        [1, 1, 4, 3],
    ];

    const scale = 30;
    let step = 0;

    // Build point entities for each line's two endpoints.
    const entities: VisualEntity[] = [];
    lines.forEach((line, index) => {
        const [x1, y1, x2, y2] = line;
        entities.push({
            id: `a-${index}`,
            type: "node" as const,
            label: "",
            value: [x1 * scale, -y1 * scale],
            state: "unvisited",
            x: x1 * scale,
            y: -y1 * scale,
            width: 0,
            height: 0,
            metadata: { index },
        });
        entities.push({
            id: `b-${index}`,
            type: "node" as const,
            label: "",
            value: [x2 * scale, -y2 * scale],
            state: "unvisited",
            x: x2 * scale,
            y: -y2 * scale,
            width: 0,
            height: 0,
            metadata: { index },
        });
    });

    const edges: VisualEdge[] = lines.map((_, index) => ({
        id: `line-${index}`,
        sourceId: `a-${index}`,
        targetId: `b-${index}`,
        label: `L${index}`,
        state: "idle",
        directed: false,
    }));

    // Frame 0: all lines.
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Half-plane intersection of ${lines.length} lines.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { lines: lines.length },
    };
    step += 1;

    // Sort the directed lines by angle; the deque sweep needs this order.
    const angle = (line: [number, number, number, number]): number => {
        const value = Math.atan2(line[3] - line[1], line[2] - line[0]);
        return value < 0 ? value + Math.PI * 2 : value;
    };

    const order = lines
        .map((_, index) => index)
        .sort((a, b) => {
            const aa = angle(lines[a] ?? [0, 0, 0, 0]);
            const ab = angle(lines[b] ?? [0, 0, 0, 0]);
            return aa - ab || a - b;
        });

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Sorted lines by angle: [${order.join(", ")}]; sweep them in this order.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { order },
    };
    step += 1;
    type HLine = { index: number; a: [number, number]; b: [number, number] };
    const cross = (line: HLine, p: [number, number]): number =>
        (line.b[0] - line.a[0]) * (p[1] - line.a[1]) - (line.b[1] - line.a[1]) * (p[0] - line.a[0]);
    const inside = (line: HLine, p: [number, number]): boolean => cross(line, p) >= -1e-9;
    const meet = (l1: HLine, l2: HLine): [number, number] | null => {
        const d1x = l1.b[0] - l1.a[0];
        const d1y = l1.b[1] - l1.a[1];
        const d2x = l2.b[0] - l2.a[0];
        const d2y = l2.b[1] - l2.a[1];
        const den = d1x * d2y - d1y * d2x;
        if (Math.abs(den) < 1e-12) {
            return null;
        }
        const t = ((l2.a[0] - l1.a[0]) * d2y - (l2.a[1] - l1.a[1]) * d2x) / den;
        return [l1.a[0] + t * d1x, l1.a[1] + t * d1y];
    };

    const sortedLines: HLine[] = order.map((idx) => {
        const [x1, y1, x2, y2] = lines[idx] ?? [0, 0, 0, 0];
        return { index: idx, a: [x1, y1], b: [x2, y2] };
    });

    const deque: HLine[] = [];
    const kept = new Set<number>();
    const refreshKept = (): void => {
        kept.clear();
        for (const line of deque) {
            kept.add(line.index);
        }
    };
    const frameEdges = (current: number): VisualEdge[] =>
        edges.map((e, edgeIndex) => ({
            ...e,
            state:
                edgeIndex === current
                    ? ("comparing" as const)
                    : kept.has(edgeIndex)
                      ? ("sorted" as const)
                      : ("idle" as const),
        }));

    for (const line of sortedLines) {
        const deg = ((angle(lines[line.index] ?? [0, 0, 0, 0]) * 180) / Math.PI).toFixed(1);
        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: frameEdges(line.index),
            description: `Constraint L${line.index} considered (angle ${deg}°).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { line: line.index, angle: deg },
        };
        step += 1;
        let popped = 0;
        while (deque.length >= 2) {
            const last = deque[deque.length - 1]!;
            const prev = deque[deque.length - 2]!;
            const p = meet(prev, last);
            if (p && !inside(line, p)) {
                deque.pop();
                popped += 1;
            } else {
                break;
            }
        }
        while (deque.length >= 2) {
            const first = deque[0]!;
            const second = deque[1]!;
            const p = meet(first, second);
            if (p && !inside(line, p)) {
                deque.shift();
                popped += 1;
            } else {
                break;
            }
        }
        deque.push(line);
        refreshKept();
        yield {
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: frameEdges(line.index),
            description:
                popped > 0
                    ? `Popped ${popped} redundant line(s); L${line.index} stays. Deque: [${[...kept].join(", ")}].`
                    : `No line made redundant; L${line.index} stays. Deque: [${[...kept].join(", ")}].`,
            codeLineNumber: 3,
            layout: "point",
            meta: { line: line.index, angle: deg, kept: kept.size },
        };
        step += 1;
    }

    // Close the deque: the wrap-around vertices must satisfy the first and last lines.
    while (deque.length >= 3) {
        const p = meet(deque[deque.length - 2]!, deque[deque.length - 1]!);
        if (p && !inside(deque[0]!, p)) {
            deque.pop();
        } else {
            break;
        }
    }
    while (deque.length >= 3) {
        const p = meet(deque[0]!, deque[1]!);
        if (p && !inside(deque[deque.length - 1]!, p)) {
            deque.shift();
        } else {
            break;
        }
    }
    refreshKept();

    const vertices: Array<[number, number]> = [];
    if (deque.length >= 3) {
        for (let k = 0; k < deque.length; k += 1) {
            const p = meet(deque[k]!, deque[(k + 1) % deque.length]!);
            if (p) {
                vertices.push(p);
            }
        }
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e, edgeIndex) =>
            kept.has(edgeIndex)
                ? { ...e, state: "sorted" as const }
                : { ...e, state: "idle" as const },
        ),
        description:
            deque.length >= 3
                ? `Intersection is a convex polygon with ${vertices.length} vertices bounded by ${kept.size} lines.`
                : "The half-planes have an empty (or degenerate) intersection.",
        codeLineNumber: 4,
        layout: "point",
        meta: {
            kept: kept.size,
            vertices: vertices.length,
            output: JSON.stringify(
                vertices.map((p) => [Number(p[0].toFixed(4)), Number(p[1].toFixed(4))]),
            ),
        },
    };
}

/** The Half-Plane Intersection module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A half-plane is one side of a line, and the intersection of any collection of half-planes is a convex region. Sorting the lines by angle and sweeping them with a deque lets each new line push out older lines that it makes redundant, leaving exactly the boundary lines of the intersection polygon.",
        invariants: [
            "The deque lines are kept in increasing angular order.",
            "After each insertion, consecutive deque lines define a vertex of the current intersection.",
            "A line popped from the deque is redundant, since its neighbors already imply it.",
        ],
        correctness:
            "In angular order, a half-plane can only be made redundant by neighbors adjacent to it in that order, so a deque check is sufficient. When a new line's intersection with the last line lies outside the previous line's half-plane, the last line cannot bound the result and is popped, and similarly at the front. Once no pops are needed, the stored lines bound a convex polygon equal to the intersection of every input half-plane.",
        complexityRationale:
            "Sorting the lines by angle costs O(n log n), and each line is pushed and popped at most once in the deque sweep, adding O(n). The deque and sorted lines use O(n) space.",
        uses: [
            "Computing the feasible region of a system of linear inequalities",
            "Finding the visible region in graphics clipping",
            "Robotics workspace and reachability analysis",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 4",
            "Shamos, Computational Geometry, PhD thesis, Yale University, 1978",
        ],
        workedExample:
            "The half-planes x >= 0, y >= 0, and x + y <= 2 are sorted by angle and inserted. None makes another redundant, so all three survive as boundary lines and their intersection is the right triangle with corners (0,0), (2,0), (0,2).",
    },

    id: "half-plane-intersection",
    name: "Half-Plane Intersection",
    category: "geometry",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // Four edges of a rectangle plus a redundant diagonal line.
    defaultInput: {
        lines: [
            [0, 0, 6, 0],
            [6, 0, 6, 4],
            [6, 4, 0, 4],
            [0, 4, 0, 0],
            [1, 1, 4, 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from all directed constraint lines",
        "sort the lines by angle and drop near-duplicates",
        "scan lines while keeping the feasible deque convex",
        "cut the deque from the back and front as needed",
        "done: surviving lines bound the convex feasible region",
    ],
};

export default module;
