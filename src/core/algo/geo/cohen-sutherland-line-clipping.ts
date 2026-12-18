/**
 * cohen-sutherland-line-clipping.ts – Cohen–Sutherland: 4-bit outcodes,
 * trivial accept/reject, then iterative endpoint clipping. Default clips
 * (−1,2)→(6,3) to (0,15/7)→(4,19/7).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function node(id: string, x: number, y: number, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            segment?: [Pt, Pt];
            window?: { minX: number; minY: number; maxX: number; maxY: number };
        } | null) ?? {};
    const seg: [Pt, Pt] = [
        [task.segment?.[0]?.[0] ?? -1, task.segment?.[0]?.[1] ?? 2],
        [task.segment?.[1]?.[0] ?? 6, task.segment?.[1]?.[1] ?? 3],
    ];
    const win = {
        minX: task.window?.minX ?? 0,
        minY: task.window?.minY ?? 0,
        maxX: task.window?.maxX ?? 4,
        maxY: task.window?.maxY ?? 4,
    };
    let step = 0;
    const code = (p: Pt) =>
        (p[0] < win.minX ? 1 : 0) |
        (p[0] > win.maxX ? 2 : 0) |
        (p[1] < win.minY ? 4 : 0) |
        (p[1] > win.maxY ? 8 : 0);
    const show = (a: Pt, b: Pt, desc: string, c: number, st: EntityState) => ({
        stepNumber: step,
        entities: [
            node("a", a[0], a[1], "a", st),
            node("b", b[0], b[1], "b", st),
            node("w0", win.minX, win.minY, "", "idle"),
            node("w1", win.maxX, win.maxY, "", "idle"),
        ],
        edges: [
            {
                id: `s-${step}`,
                sourceId: "a",
                targetId: "b",
                label: "",
                state: "path" as EntityState,
                directed: false,
            },
        ],
        description: desc,
        codeLineNumber: c,
        layout: "point" as const,
        meta: { progress: step } as VisualFrame["meta"],
    });
    let [a, b] = seg;
    yield show(
        a,
        b,
        `Segment (${a})→(${b}); outcodes ${code(a).toString(2)}/${code(b).toString(2)}.`,
        0,
        "highlight",
    );
    step += 1;
    let guard = 0;
    for (;;) {
        const ca = code(a),
            cb = code(b);
        yield show(
            a,
            b,
            `Outcodes ${ca.toString(2)}/${cb.toString(2)}: shared outside bits ${(ca & cb).toString(2)}.`,
            2,
            "comparing",
        );
        step += 1;
        if ((ca | cb) === 0) {
            yield show(a, b, "Trivial accept – both endpoints inside.", 1, "comparing");
            step += 1;
            yield show(a, b, "Accepted: stop clipping.", 5, "sorted");
            step += 1;
            break;
        }
        if ((ca & cb) !== 0) {
            yield {
                stepNumber: step,
                entities: [
                    node("a", a[0], a[1], "a", "swapped"),
                    node("b", b[0], b[1], "b", "swapped"),
                ],
                edges: [],
                description: "Trivial reject – shared outside bit.",
                codeLineNumber: 2,
                layout: "point",
                meta: { clipped: "none" },
            };
            step += 1;
            yield show(a, b, "Rejected: stop clipping.", 5, "swapped");
            step += 1;
            return;
        }
        const out = ca !== 0 ? ca : cb;
        let x = 0,
            y = 0;
        if (out & 8) {
            x = a[0] + ((b[0] - a[0]) * (win.maxY - a[1])) / (b[1] - a[1]);
            y = win.maxY;
        } else if (out & 4) {
            x = a[0] + ((b[0] - a[0]) * (win.minY - a[1])) / (b[1] - a[1]);
            y = win.minY;
        } else if (out & 2) {
            y = a[1] + ((b[1] - a[1]) * (win.maxX - a[0])) / (b[0] - a[0]);
            x = win.maxX;
        } else {
            y = a[1] + ((b[1] - a[1]) * (win.minX - a[0])) / (b[0] - a[0]);
            x = win.minX;
        }
        if (ca !== 0) a = [x, y];
        else b = [x, y];
        yield show(
            a,
            b,
            `Clipped one endpoint → (${a.map((v) => v.toFixed(2))})→(${b.map((v) => v.toFixed(2))}).`,
            3,
            "comparing",
        );
        step += 1;
        yield show(
            a,
            b,
            `Outcodes recomputed: ${code(a).toString(2)}/${code(b).toString(2)}; repeat the tests.`,
            4,
            "comparing",
        );
        step += 1;
        if (++guard > 5) break;
    }
    yield {
        stepNumber: step,
        entities: [
            node("a", a[0], a[1], "a", "sorted"),
            node("b", b[0], b[1], "b", "sorted"),
            node("w0", win.minX, win.minY, "", "idle"),
            node("w1", win.maxX, win.maxY, "", "idle"),
        ],
        edges: [
            {
                id: "final",
                sourceId: "a",
                targetId: "b",
                label: "",
                state: "path" as EntityState,
                directed: false,
            },
        ],
        description: `Visible part (${a.map((v) => v.toFixed(2))})→(${b.map((v) => v.toFixed(2))}).`,
        codeLineNumber: 6,
        layout: "point",
        meta: { clipped: [a, b].map(([x, y]) => `${x},${y}`) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cohen-Sutherland clipping assigns each endpoint a 4-bit outcode recording which sides of the clipping rectangle it lies outside. If both outcodes are zero the segment is entirely inside; if their bitwise AND is nonzero both ends share an outside side and the segment is entirely out. Otherwise the segment is cut against one boundary at a time until one of those tests succeeds.",
        invariants: [
            "An outcode bit is set exactly when the endpoint violates that boundary.",
            "Each clip operation replaces an outside endpoint with a point on the boundary, clearing its violating bit.",
            "The visible subsegment is preserved at every step.",
        ],
        correctness:
            "A shared set bit means both endpoints lie beyond the same half-plane, and a convex rectangle cannot be reached between them, so rejection is safe. When both codes are zero the whole segment lies in the convex intersection of the four half-planes, so acceptance is safe. Otherwise clipping one endpoint at a violated boundary moves it onto that boundary without removing any visible portion, and each pass clears at least one bit, so the loop terminates at a correct accept or reject decision.",
        complexityRationale:
            "At most four boundaries can be violated, so only a constant number of clip iterations run and time is O(1) per segment. A handful of integers and coordinates are stored, giving O(1) space.",
        uses: [
            "Rejecting off-screen lines in a 2D graphics pipeline",
            "Viewport clipping in windowing systems",
            "Preprocessing segments before rasterization",
        ],
        references: [
            "Foley et al., Computer Graphics: Principles and Practice, Chapter 3",
            "Cohen and Sutherland, A 2D Clip and Windowing Algorithm, 1973",
        ],
        workedExample:
            "Clipping the segment from (-1,2) to (6,3) against a window with 0 <= x <= 4 gives outcodes with the left bit set for the first endpoint and the right bit set for the second. Clipping to x = 0 gives (0, 15/7) and clipping to x = 4 gives (4, 19/7), the visible portion of the line.",
    },

    id: "cohen-sutherland-line-clipping",
    name: "Cohen–Sutherland Line Clipping",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        segment: [
            [-1, 2],
            [6, 3],
        ],
        window: { minX: 0, minY: 0, maxX: 4, maxY: 4 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from segment endpoints with 4-bit outcodes",
        "when both outcodes are zero: trivially accept the segment",
        "when endpoints share an outside bit: trivially reject it",
        "otherwise clip the outside endpoint at the window edge",
        "recompute its outcode and repeat the tests",
        "stop once the segment is accepted or rejected",
        "done: the visible part of the segment stays on screen",
    ],
};

export default module;
