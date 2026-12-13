/**
 * coons-patch.ts – Bilinear Coons patch from four boundary curves.
 *
 * A Coons patch fills the region between four boundary curves so that the
 * result matches every boundary exactly. If the bottom and top curves are
 * C0(u) and C1(u) and the left and right curves are D0(v) and D1(v), the
 * patch is the blend of the two ruled surfaces minus the bilinear surface
 * that interpolates the four corners:
 *
 *   S(u,v) = (1-v)C0(u) + vC1(u) + (1-u)D0(v) + uD1(v) - B(u,v)
 *
 * Time O(N^2) for an N x N sample grid, Space O(N^2).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Cubic = [Pt, Pt, Pt, Pt];

const N = 5;

const BOTTOM: Cubic = [
    [0, 0],
    [3, -2],
    [7, -2],
    [10, 0],
];
const TOP: Cubic = [
    [0, 8],
    [3, 10],
    [7, 10],
    [10, 8],
];
const LEFT: Cubic = [
    [0, 0],
    [-2, 3],
    [-2, 5],
    [0, 8],
];
const RIGHT: Cubic = [
    [10, 0],
    [12, 3],
    [12, 5],
    [10, 8],
];

function bezier(c: Cubic, t: number): Pt {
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

function corner(u: number, v: number): Pt {
    const p00 = BOTTOM[0];
    const p10 = BOTTOM[3];
    const p01 = TOP[0];
    const p11 = TOP[3];
    return [
        (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + (1 - u) * v * p01[0] + u * v * p11[0],
        (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + (1 - u) * v * p01[1] + u * v * p11[1],
    ];
}

interface Stage {
    active: (i: number, j: number) => boolean;
    position: (i: number, j: number) => Pt;
}

function ruled(u: number, v: number): Pt {
    const c0 = bezier(BOTTOM, u);
    const c1 = bezier(TOP, u);
    const d0 = bezier(LEFT, v);
    const d1 = bezier(RIGHT, v);
    return [
        (1 - v) * c0[0] + v * c1[0] + (1 - u) * d0[0] + u * d1[0],
        (1 - v) * c0[1] + v * c1[1] + (1 - u) * d0[1] + u * d1[1],
    ];
}

function coons(u: number, v: number): Pt {
    const r = ruled(u, v);
    const b = corner(u, v);
    return [r[0] - b[0], r[1] - b[1]];
}

function boundaryPosition(i: number, j: number): Pt {
    const u = i / N;
    const v = j / N;
    if (j === 0) return bezier(BOTTOM, u);
    if (j === N) return bezier(TOP, u);
    if (i === 0) return bezier(LEFT, v);
    return bezier(RIGHT, v);
}

function stageFor(line: number): Stage {
    if (line <= 1) {
        return { active: (i, j) => i === 0 || j === 0 || i === N || j === N, position: boundaryPosition };
    }
    if (line === 2) {
        return {
            active: (i, j) => j === 0 || j === N,
            position: (i, j) => bezier(j === 0 ? BOTTOM : TOP, i / N),
        };
    }
    if (line === 3) {
        return {
            active: (i, j) => i === 0 || i === N || j === 0 || j === N,
            position: boundaryPosition,
        };
    }
    if (line === 4) {
        return { active: () => true, position: (i, j) => ruled(i / N, j / N) };
    }
    if (line === 5) {
        return { active: () => true, position: (i, j) => corner(i / N, j / N) };
    }
    return { active: () => true, position: (i, j) => coons(i / N, j / N) };
}

function gridFrame(
    line: number,
    step: number,
    description: string,
    final: boolean,
): VisualFrame {
    const stage = stageFor(line);
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    for (let j = 0; j <= N; j += 1) {
        for (let i = 0; i <= N; i += 1) {
            if (!stage.active(i, j)) continue;
            const p = stage.position(i, j);
            entities.push({
                id: `g-${i}-${j}`,
                type: "node",
                label: `${i},${j}`,
                value: [p[0], p[1]],
                state: final ? "sorted" : i === 0 || j === 0 || i === N || j === N ? "highlight" : "active",
                x: p[0],
                y: p[1],
                width: 0,
                height: 0,
                metadata: { u: i / N, v: j / N, x: p[0], y: p[1] },
            });
            if (i > 0 && stage.active(i - 1, j)) {
                edges.push({
                    id: `h-${i}-${j}`,
                    sourceId: `g-${i - 1}-${j}`,
                    targetId: `g-${i}-${j}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
            if (j > 0 && stage.active(i, j - 1)) {
                edges.push({
                    id: `v-${i}-${j}`,
                    sourceId: `g-${i}-${j - 1}`,
                    targetId: `g-${i}-${j}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }
    return {
        stepNumber: step,
        entities,
        edges,
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { line, samples: entities.length, grid: N },
    };
}

function* run(_input: unknown): Generator<VisualFrame, void, unknown> {
    let step = 0;
    yield gridFrame(0, step++, "Four boundary curves define the patch.", false);
    yield gridFrame(1, step++, "Corners agree: each pair of curves shares its endpoints.", false);
    yield gridFrame(2, step++, "Sample the bottom and top curves along u.", false);
    yield gridFrame(3, step++, "Sample the left and right curves along v.", false);
    yield gridFrame(4, step++, "Add the two ruled surfaces.", false);
    yield gridFrame(5, step++, "Subtract the bilinear corner surface.", false);
    yield gridFrame(6, step++, "The Coons formula gives the blended patch.", false);
    yield gridFrame(7, step++, "Done: the sampled grid fills the patch and matches its boundary.", true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Coons patch is a way to fill a four-sided hole smoothly. Two ruled surfaces interpolate the boundary in each direction, but adding them double-counts the corners, so the bilinear surface through the four corners is subtracted once. The result matches all four boundary curves exactly and blends the interior smoothly.",
        invariants: [
            "On every boundary edge the patch equals the corresponding boundary curve.",
            "At each corner the patch equals the shared corner point.",
            "The interior is a linear blend of the two ruled surfaces minus the bilinear corner term.",
        ],
        correctness:
            "Fix v = 0. Then the top curve term vanishes, the bilinear term becomes (1-u)P00 + uP10, and the formula reduces to C0(u) + (1-u)D0(0) + uD1(0) - ((1-u)P00 + uP10). Because D0(0) = P00 and D1(0) = P10, the extra terms cancel and the result is exactly C0(u). The same cancellation happens on the other three edges, so the patch interpolates the boundary. Inside the domain the formula is a continuous bilinear blend of the four curves, which is the defining property of a transfinite interpolant.",
        complexityRationale:
            "Each of the N^2 sample points evaluates four cubic curves and a bilinear term, which is constant work per point. Storing the grid costs O(N^2) and the running time is O(N^2).",
        uses: [
            "Filling a four-sided region in computer-aided geometric design",
            "Building surfaces from boundary curves in mesh generation",
            "Blending image or texture coordinates across a patch",
        ],
        references: [
            "Coons, Surfaces for Computer-Aided Design of Space Forms, MIT Project MAC (1967)",
            "Farin, Curves and Surfaces for CAGD, 5th edition, Chapter 16",
        ],
        workedExample:
            "Take a unit square with straight boundaries: bottom from (0,0) to (1,0), top from (0,1) to (1,1), left from (0,0) to (0,1), right from (1,0) to (1,1). The two ruled surfaces sum to (u, v) + (u, v) = (2u, 2v), and the bilinear corner term is (u, v). Subtracting gives S(u,v) = (u,v), the identity map of the square.",
    },
    id: "coons-patch",
    name: "Coons Patch",
    category: "geometry",
    complexity: { time: "O(N²)", space: "O(N²)" },
    defaultInput: {},
    visualType: "graph",
    run,
    pseudocode: [
        "start from four boundary curves",
        "check that adjacent curves share their corners",
        "evaluate the bottom and top curves at u",
        "evaluate the left and right curves at v",
        "add the two ruled surfaces",
        "subtract the bilinear corner surface",
        "the Coons formula gives S(u,v)",
        "done: the sampled grid fills the patch",
    ],
};

export default module;
