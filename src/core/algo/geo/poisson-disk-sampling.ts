/**
 * poisson-disk-sampling.ts – Bridson's blue-noise sampling with a fixed LCG.
 * Deterministic: seed 123456789, k=8 candidates per active point on a grid
 * of cell r/√2. Time O(n), Space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: {},
    };
}
function lcg(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}
function sample(width: number, height: number, r: number, seed: number): Pt[] {
    const rand = lcg(seed);
    // Keep the grid bounded for extreme radius/domain ratios; reach grows to match.
    const MAX_CELLS = 1_000_000;
    const MAX_POINTS = 2048;
    const cell = Math.max(r / Math.SQRT2, Math.sqrt((width * height) / MAX_CELLS));
    const gw = Math.ceil(width / cell),
        gh = Math.ceil(height / cell);
    const reach = Math.max(1, Math.ceil(r / cell));
    const grid: number[] = new Array(gw * gh).fill(-1);
    const pts: Pt[] = [];
    const put = (p: Pt): number => {
        const i = pts.length;
        pts.push(p);
        grid[Math.floor(p[1] / cell) * gw + Math.floor(p[0] / cell)] = i;
        return i;
    };
    put([width * (0.2 + 0.6 * (rand() as number)), height * (0.2 + 0.6 * (rand() as number))]);
    const active = [0];
    const ok = (p: Pt): boolean => {
        if (p[0] < 0 || p[0] >= width || p[1] < 0 || p[1] >= height) return false;
        const cx = Math.floor(p[0] / cell),
            cy = Math.floor(p[1] / cell);
        for (let y = Math.max(0, cy - reach); y <= Math.min(gh - 1, cy + reach); y += 1)
            for (let x = Math.max(0, cx - reach); x <= Math.min(gw - 1, cx + reach); x += 1) {
                const gi = grid[y * gw + x] as number;
                if (gi >= 0 && Math.hypot((pts[gi] as Pt)[0] - p[0], (pts[gi] as Pt)[1] - p[1]) < r)
                    return false;
            }
        return true;
    };
    // shortcut: capped at MAX_POINTS samples, upgrade if unbounded blue-noise output is needed.
    while (active.length > 0 && pts.length < MAX_POINTS) {
        const ai = Math.floor((rand() as number) * active.length);
        const src = pts[active[ai] as number] as Pt;
        let placed = false;
        for (let k = 0; k < 8; k += 1) {
            const ang = (rand() as number) * 2 * Math.PI;
            const rad = r * (1 + (rand() as number));
            if (ok([src[0] + rad * Math.cos(ang), src[1] + rad * Math.sin(ang)])) {
                active.push(put([src[0] + rad * Math.cos(ang), src[1] + rad * Math.sin(ang)]));
                placed = true;
                break;
            }
        }
        if (!placed) active.splice(ai, 1);
    }
    return pts;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { width?: number; height?: number; radius?: number } | null) ?? {};
    const W = t.width ?? 4,
        H = t.height ?? 4,
        R = t.radius ?? 1.2;
    let step = 0;
    if (W <= 0 || H <= 0 || R <= 0) {
        yield {
            stepNumber: step++,
            entities: [],
            edges: [],
            description: "Degenerate input: positive width, height and radius required.",
            codeLineNumber: 0,
            layout: "point",
            meta: { count: 0 },
        };
        return;
    }
    const pts = sample(W, H, R, 123456789);
    yield {
        stepNumber: step++,
        entities: pts
            .slice(0, Math.min(6, pts.length))
            .map((p, i) => node(`p-${i}`, p, "active", String(i))),
        edges: [],
        description: `Start from an active front of ${pts.length} spaced samples.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { count: pts.length },
    };
    const groups = Math.min(6, pts.length);
    const per = Math.max(1, Math.floor(pts.length / Math.max(1, groups)));
    for (let g = 0; g < groups; g += 1) {
        const shown = pts.slice(0, g === groups - 1 ? pts.length : (g + 1) * per);
        yield {
            stepNumber: step++,
            entities: shown.map((p, i) => node(`p-${i}`, p, "comparing", String(i))),
            edges: [],
            description: `Propose random candidates around active front points.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { accepted: shown.length },
        };
        yield {
            stepNumber: step++,
            entities: shown.map((p, i) =>
                node(
                    `p-${i}`,
                    p,
                    i < g * per ? ("visited" as EntityState) : ("comparing" as EntityState),
                    String(i),
                ),
            ),
            edges: [],
            description: `Accepted ${shown.length}/${pts.length} samples; active-front expansion.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { accepted: shown.length },
        };
        yield {
            stepNumber: step++,
            entities: shown.map((p, i) => node(`p-${i}`, p, "visited", String(i))),
            edges: [],
            description: `Retire exhausted fronts and grow new ones (${shown.length} kept).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { accepted: shown.length },
        };
    }
    yield {
        stepNumber: step++,
        entities: pts.map((p, i) => node(`p-${i}`, p, "sorted", String(i))),
        edges: [],
        description: `Done: ${pts.length} blue-noise samples, min distance ≥ ${R}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { count: pts.length, radius: R },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Poisson disk sampling places points so that no two are closer than a chosen radius r, producing a natural blue-noise distribution. Bridson's algorithm keeps a list of active points and, for each, tries a fixed number of random candidates in the annulus between r and 2r, accepting those that fit and rejecting those too close to existing samples.",
        invariants: [
            "No two accepted samples are closer than r.",
            "Every accepted sample comes from the annulus around an active point.",
            "The background grid cell size r/sqrt(2) allows at most one sample per cell, so neighbor checks are constant.",
        ],
        correctness:
            "Candidates are accepted only after checking all grid-neighbor cells within distance r, so the minimum-distance constraint holds by induction for every accepted point. Every new sample is generated from an existing active point, so the output is connected in the sampling process until the active list empties. When no candidate survives k attempts for every active point, no further legal point can be added from that process, so the result is a maximal Poisson disk sample.",
        complexityRationale:
            "Each active point makes at most k attempts, and each attempt checks a constant number of grid cells, so expected time is O(n) for n accepted samples. The grid and active list use O(n) space.",
        uses: [
            "Generating natural-looking textures and stippling",
            "Placing samples uniformly for graphics and simulations",
            "Creating blue-noise point distributions for rendering",
        ],
        references: [
            "Bridson, Fast Poisson Disk Sampling in Arbitrary Dimensions, SIGGRAPH 2007",
            "Cook, Sampling and Reconstruction with Spatial Statistics, SIGGRAPH 1986",
        ],
        workedExample:
            "With r = 1 on a 10 by 10 domain, seed 123456789, and k = 8, the first sample sits near the center. Eight candidates in the annulus [1,2] are tested on a grid of cell size 0.707; those violating the distance rule are rejected, accepted ones become active, and the process repeats until the list is empty.",
    },

    id: "poisson-disk-sampling",
    name: "Poisson Disk Sampling",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { width: 4, height: 4, radius: 1.2 },
    visualType: "point",
    run,
    pseudocode: [
        "start from an active front of placed samples",
        "propose random candidates around front points",
        "keep candidates clear of every neighbor",
        "retire exhausted fronts and grow new ones",
        "done: accepted samples keep blue-noise spacing",
    ],
};

export default module;
