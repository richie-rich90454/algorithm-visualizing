/**
 * skyline-divide-conquer.ts – Skyline (divide and conquer).
 * Buildings [1,4,3],[2,5,5],[6,2,7] split at the median: each half's
 * silhouette is solved recursively, then the merge walks both strips
 * keeping the higher contour and dropping redundant points.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type B = [number, number, number];
type Pt = [number, number];

function merge(a: Pt[], b: Pt[]): Pt[] {
    const out: Pt[] = [];
    let i = 0;
    let j = 0;
    let ha = 0;
    let hb = 0;
    let cur = -1;
    while (i < a.length || j < b.length) {
        const xa = i < a.length ? (a[i]?.[0] ?? Infinity) : Infinity;
        const xb = j < b.length ? (b[j]?.[0] ?? Infinity) : Infinity;
        const x = Math.min(xa, xb);
        if (xa <= xb) {
            ha = a[i]?.[1] ?? 0;
            i += 1;
        }
        if (xb <= xa) {
            hb = b[j]?.[1] ?? 0;
            j += 1;
        }
        const h = Math.max(ha, hb);
        if (h !== cur) {
            out.push([x, h]);
            cur = h;
        }
    }
    return out;
}

function solve(bs: B[]): Pt[] {
    if (bs.length === 0) return [];
    if (bs.length === 1) {
        const [l, h, r] = bs[0] as B;
        return [
            [l, h],
            [r, 0],
        ];
    }
    const m = Math.floor(bs.length / 2);
    return merge(solve(bs.slice(0, m)), solve(bs.slice(m)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { buildings?: B[] } | null) ?? {};
    const bs: B[] = (
        Array.isArray(cfg.buildings) && cfg.buildings.length > 0
            ? cfg.buildings
            : [
                  [1, 4, 3],
                  [2, 5, 5],
                  [6, 2, 7],
              ]
    ).slice(0, 5) as B[];
    // The merge assumes each building list is sorted by left edge.
    bs.sort((p, q) => p[0] - q[0]);
    const xs: number[] = [];
    for (const [l, , r] of bs)
        for (let x = l; x <= r && xs.length < 200; x += 1) if (!xs.includes(x)) xs.push(x);
    xs.sort((p, q) => p - q);
    const heightAt = (x: number): number =>
        bs.reduce((m, [l, h, r]) => (x >= l && x < r ? Math.max(m, h) : m), 0);
    const left = solve(bs.slice(0, Math.ceil(bs.length / 2)));
    const right = solve(bs.slice(Math.ceil(bs.length / 2)));
    const full = solve(bs);
    let step = 0;
    const frame = (pts: Pt[], desc: string): VisualFrame => {
        const keys = new Set(pts.map(([x]) => x));
        const entities: VisualEntity[] = xs.map((x) => ({
            id: `x-${x}`,
            type: "bar" as const,
            label: String(heightAt(x)),
            value: heightAt(x),
            state: (keys.has(x) ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: x },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: desc,
            codeLineNumber: Math.min(step, 6),
            layout: "array",
            meta: { keyPoints: pts.map(([x, h]) => `${x},${h}`) },
        };
    };
    yield frame(
        [],
        `${bs.length} buildings over x=[${xs.join(",")}]; split at the median building.`,
    );
    step += 1;
    yield frame(left, `Left half silhouette: [${left.map(([x, h]) => `(${x},${h})`).join(" ")}].`);
    step += 1;
    yield frame(
        right,
        `Right half silhouette: [${right.map(([x, h]) => `(${x},${h})`).join(" ")}].`,
    );
    step += 1;
    yield frame(
        full,
        `Merge: sweep x left→right, track both heights, keep the max, emit on change.`,
    );
    step += 1;
    yield frame(full, `Skyline [${full.map(([x, h]) => `(${x},${h})`).join(" ")}] in O(n log n).`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The skyline problem computes the outline formed by a set of buildings. Divide and conquer splits the buildings in two, recursively computes each half's silhouette as key points (x, height), and merges them by sweeping left to right, taking the maximum of the two heights at each x and emitting a point whenever the height changes.",
        invariants: [
            "A silhouette is a sequence of key points with non-decreasing x that ends at height 0.",
            "At any x the merged height is the maximum of the two halves' heights, equal to the tallest building covering x.",
            "Consecutive points with the same height are removed.",
        ],
        correctness:
            "A single building gives the base case of a left point at its height and a right point at zero. The merge processes key points from both halves in x order; because the upper envelope of two silhouettes is their pointwise maximum, keeping the larger active height and emitting only on changes yields the combined silhouette. Induction over the recursion proves correctness.",
        complexityRationale:
            "The split is balanced and merging two silhouettes is linear in their combined size, giving T(n)=2T(n/2)+O(n), which solves to O(n log n) time. The recursive silhouettes use O(n) space.",
        uses: [
            "Computer graphics and architectural visualization",
            "Constructing city skylines from building data",
            "Geographic information systems and terrain profiles",
            "CAD, image compositing and horizontal visibility problems",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms (CLRS), Chapter 4",
            "Bentley, Programming Pearls (the skyline problem)",
        ],
        workedExample:
            "Buildings [1,4,3], [2,5,5] and [6,2,7], given as left, height and right, split into two halves. The first two yield (1,4),(2,5),(5,0); the last yields (6,2),(7,0). Merging the sweeps gives the full skyline (1,4),(2,5),(5,0),(6,2),(7,0) in O(n log n).",
    },
    id: "skyline-divide-conquer",
    name: "Skyline Divide & Conquer",
    category: "geometry",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        buildings: [
            [1, 4, 3],
            [2, 5, 5],
            [6, 2, 7],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize buildings split at the median building",
        "solve left half silhouette recursively",
        "solve right half silhouette recursively",
        "merge halves: sweep x keeping the higher height",
        "done: full skyline reported in O(n log n)",
    ],
};

export default module;
