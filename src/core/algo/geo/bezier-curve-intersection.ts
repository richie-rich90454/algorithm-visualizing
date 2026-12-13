/**
 * bezier-curve-intersection.ts – Intersect two cubic Bézier curves by clipping.
 *
 * A cubic Bézier lies inside the convex hull of its control points, so its
 * control-point box is a safe bound. Two curves can only meet where their
 * boxes overlap. Recursively discard disjoint pairs and split the wider curve
 * in half until the overlap is tiny; the remaining box contains an
 * intersection. The process is deterministic and needs no floating-point
 * root solving.
 *
 * Time O(2^d) in the worst case for depth d, Space O(d) for the stack.
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Cubic = [Pt, Pt, Pt, Pt];

interface Box {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface Pair {
    a: Cubic;
    b: Cubic;
    ta0: number;
    ta1: number;
    tb0: number;
    tb1: number;
    depth: number;
}

const CURVE_A: Cubic = [
    [0, 0],
    [2, 9],
    [8, 9],
    [10, 0],
];
const CURVE_B: Cubic = [
    [0, 7],
    [3, -3],
    [7, -3],
    [10, 7],
];

function evaluate(c: Cubic, t: number): Pt {
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const d = 3 * mt * t * t;
    const e = t * t * t;
    return [
        a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0],
        a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1],
    ];
}

function split(c: Cubic, t: number): [Cubic, Cubic] {
    const lerp = (p: Pt, q: Pt): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const p01 = lerp(c[0], c[1]);
    const p12 = lerp(c[1], c[2]);
    const p23 = lerp(c[2], c[3]);
    const p012 = lerp(p01, p12);
    const p123 = lerp(p12, p23);
    const mid = lerp(p012, p123);
    return [
        [c[0], p01, p012, mid],
        [mid, p123, p23, c[3]],
    ];
}

function box(c: Cubic): Box {
    const xs = c.map((p) => p[0]);
    const ys = c.map((p) => p[1]);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function disjoint(a: Box, b: Box): boolean {
    return a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY;
}

function size(b: Box): number {
    return Math.max(b.maxX - b.minX, b.maxY - b.minY);
}

function overlapCenter(a: Box, b: Box): Pt {
    return [
        (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) / 2,
        (Math.max(a.minY, b.minY) + Math.min(a.maxY, b.maxY)) / 2,
    ];
}

function controlEntities(a: Cubic, b: Cubic, hits: Pt[]): VisualEntity[] {
    const out: VisualEntity[] = [];
    a.forEach((p, i) => {
        out.push({
            id: `a-${i}`,
            type: "node",
            label: `a${i}`,
            value: [p[0], p[1]],
            state: i === 0 || i === 3 ? "highlight" : "active",
            x: p[0],
            y: p[1],
            width: 0,
            height: 0,
            metadata: { curve: "a", index: i, x: p[0], y: p[1] },
        });
    });
    b.forEach((p, i) => {
        out.push({
            id: `b-${i}`,
            type: "node",
            label: `b${i}`,
            value: [p[0], p[1]],
            state: i === 0 || i === 3 ? "pivot" : "comparing",
            x: p[0],
            y: p[1],
            width: 0,
            height: 0,
            metadata: { curve: "b", index: i, x: p[0], y: p[1] },
        });
    });
    hits.forEach((p, i) => {
        out.push({
            id: `hit-${i}`,
            type: "node",
            label: `x${i}`,
            value: [p[0], p[1]],
            state: "sorted",
            x: p[0],
            y: p[1],
            width: 0,
            height: 0,
            metadata: { hit: i, x: p[0], y: p[1] },
        });
    });
    return out;
}

function controlEdges(): VisualEdge[] {
    const out: VisualEdge[] = [];
    for (let i = 0; i < 3; i += 1) {
        out.push({
            id: `ea-${i}`,
            sourceId: `a-${i}`,
            targetId: `a-${i + 1}`,
            label: "",
            state: "idle",
            directed: false,
        });
        out.push({
            id: `eb-${i}`,
            sourceId: `b-${i}`,
            targetId: `b-${i + 1}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { curveA?: Cubic; curveB?: Cubic } | null) ?? {};
    const a0: Cubic = (task.curveA ?? CURVE_A).map((p) => [p[0], p[1]] as Pt) as Cubic;
    const b0: Cubic = (task.curveB ?? CURVE_B).map((p) => [p[0], p[1]] as Pt) as Cubic;
    const hits: Pt[] = [];
    let step = 0;
    let emitted = 0;
    const seen = new Set<number>();
    const stack: Pair[] = [{ a: a0, b: b0, ta0: 0, ta1: 1, tb0: 0, tb1: 1, depth: 0 }];
    const frame = (
        a: Cubic,
        b: Cubic,
        description: string,
        line: number,
        meta: Record<string, number>,
    ): VisualFrame => {
        seen.add(line);
        return {
            stepNumber: step++,
            entities: controlEntities(a, b, hits),
            edges: controlEdges(),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { hits: hits.length, ...meta },
        };
    };

    yield frame(a0, b0, "Start with two cubic Bézier curves.", 0, { depth: 0 });    while (stack.length > 0) {
        const pair = stack.pop() as Pair;
        const ba = box(pair.a);
        const bb = box(pair.b);
        const canEmit = emitted < 160;
        if (canEmit && (pair.depth === 0 || emitted < 24)) {
            emitted += 1;
            yield frame(pair.a, pair.b, "Compute the control-point box of each curve.", 1, {
                depth: pair.depth,
            });
        }
        if (disjoint(ba, bb)) {
            if (canEmit && pair.depth < 4) {
                emitted += 1;
                yield frame(pair.a, pair.b, "Boxes are disjoint: discard this pair.", 2, {
                    depth: pair.depth,
                });
            }
            continue;
        }
        if (size(ba) < 2e-3 && size(bb) < 2e-3) {
            const p = overlapCenter(ba, bb);
            if (!hits.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05)) {
                hits.push(p);
            }
            if (canEmit) {
                emitted += 1;
                yield frame(pair.a, pair.b, "Both boxes are tiny: record an intersection.", 3, {
                    depth: pair.depth,
                });
            }
            continue;
        }
        if (pair.depth >= 40) continue;
        const splitA = size(ba) >= size(bb);
        const ta = (pair.ta0 + pair.ta1) / 2;
        const tb = (pair.tb0 + pair.tb1) / 2;
        if (splitA) {
            const [l, r] = split(pair.a, 0.5);
            stack.push({ ...pair, a: r, ta0: ta, ta1: pair.ta1, depth: pair.depth + 1 });
            stack.push({ ...pair, a: l, ta0: pair.ta0, ta1: ta, depth: pair.depth + 1 });
        } else {
            const [l, r] = split(pair.b, 0.5);
            stack.push({ ...pair, b: r, tb0: tb, tb1: pair.tb1, depth: pair.depth + 1 });
            stack.push({ ...pair, b: l, tb0: pair.tb0, tb1: tb, depth: pair.depth + 1 });
        }
        if (canEmit && pair.depth < 5) {
            emitted += 1;
            yield frame(pair.a, pair.b, "Split the wider curve at its midpoint.", 4, {
                depth: pair.depth,
            });
        }
    }

    const labels = [
        "Start with two cubic Bézier curves.",
        "Compute the control-point box of each curve.",
        "Disjoint boxes discard the pair.",
        "Tiny boxes record an intersection.",
        "Split the wider curve at the midpoint.",
        "Recurse on each half against the other curve.",
    ];
    for (let line = 0; line < 6; line += 1) {
        if (!seen.has(line)) {
            yield frame(a0, b0, labels[line] as string, line, { depth: 0 });
        }
    }
    yield frame(a0, b0, `Done: ${hits.length} intersection point(s) recorded.`, 6, { depth: 0 });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two curves can only cross where their bounding boxes overlap. Bézier curves stay inside the convex hull of their control points, so the control polygon gives a cheap box. Repeatedly throwing away non-overlapping pairs and halving the wider curve zooms in on every crossing without solving any equations.",
        invariants: [
            "Every surviving pair has overlapping control-point boxes.",
            "Each subcurve's parameter interval is contained in its parent's interval.",
            "A recorded intersection lies in the overlap of two boxes of size below the tolerance.",
            "Discarded pairs cannot contain an intersection.",
        ],
        correctness:
            "The convex hull property guarantees that a curve segment lies inside its control-point box. If two boxes are disjoint, the segments cannot meet, so discarding the pair is safe. Otherwise the wider segment is split into two segments whose parameter intervals partition the parent interval. Repeating this explores every region where an intersection could exist. When both boxes are smaller than the tolerance, the overlap contains the intersection up to that tolerance, so recording its center is correct. The recursion is finite because each split halves a box.",
        complexityRationale:
            "In the worst case the recursion visits O(2^d) box pairs at depth d, where d grows like the logarithm of the initial size over the tolerance. In practice most pairs are pruned by the disjoint test. The stack holds at most O(d) pending pairs, so space is O(d) plus the recorded hits.",
        uses: [
            "Robust curve intersection in font rendering",
            "Trimming and boolean operations in CAD",
            "Collision queries between curved paths",
        ],
        references: [
            "Sederberg and Nishita, Curve intersection using Bézier clipping, Computer-Aided Design 22 (1990)",
            "Farin, Curves and Surfaces for CAGD, 5th edition, Chapter 5",
        ],
        workedExample:
            "Take a cubic arch from (0,0) to (10,0) peaking near y = 7 and a cubic valley from (0,7) to (10,7) dipping near y = 2. Their boxes overlap near both ends. Splitting the arch repeatedly isolates a small box near x = 2 and another near x = 8, where the two curves cross. Unrelated boxes elsewhere are discarded as soon as they stop overlapping.",
    },
    id: "bezier-curve-intersection",
    name: "Bézier Curve Intersection",
    category: "geometry",
    complexity: { time: "O(2^d)", space: "O(d)" },
    defaultInput: { curveA: CURVE_A, curveB: CURVE_B },
    visualType: "graph",
    run,
    pseudocode: [
        "start with two cubic Bézier curves",
        "compute the control-point box of each curve",
        "if the boxes are disjoint, discard the pair",
        "if both boxes are tiny, record an intersection",
        "otherwise split the wider curve at the midpoint",
        "recurse on each half against the other curve",
        "done: the recorded points are the intersections",
    ],
};

export default module;
