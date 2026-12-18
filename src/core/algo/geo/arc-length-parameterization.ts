/**
 * arc-length-parameterization.ts – Resample a polyline at equal arc length.
 *
 * The cumulative length at every vertex turns the polyline into a 1D ruler.
 * For each target distance the algorithm binary-searches the containing
 * segment and interpolates inside it, so the output samples are evenly spaced
 * along the curve regardless of how uneven the original edges are.
 *
 * Time: O(n + m log n) for n vertices and m samples. Space: O(n + m).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; samples?: number } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [1, 0],
        [1, 1],
        [4, 1],
        [4, 4],
        [6, 4],
    ];
    const n = points.length;
    const m = Math.max(2, Math.round(task.samples ?? 9));

    const cumulative = new Array<number>(n).fill(0);
    const samples: Pt[] = [];
    let step = 0;

    const emit = (
        codeLineNumber: number,
        description: string,
        activeSegment: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((p, i) =>
            node(
                `v-${i}`,
                p,
                i === activeSegment || i === activeSegment + 1 ? "active" : "idle",
                `V${i}`,
            ),
        );
        samples.forEach((p, index) => entities.push(node(`s-${index}`, p, "sorted", `S${index}`)));
        const edges = [];
        for (let i = 0; i + 1 < n; i += 1) {
            edges.push({
                id: `seg-${i}`,
                sourceId: `v-${i}`,
                targetId: `v-${i + 1}`,
                label: "",
                state: i === activeSegment ? ("active" as const) : ("idle" as const),
                directed: false,
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { sampleCount: samples.length, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start from a polyline with ${n} vertices and request ${m} samples.`, -1);

    if (n < 2) {
        yield emit(0, `Need at least two vertices to measure arc length; ${n} given.`, -1);
        return;
    }

    for (let i = 1; i < n; i += 1) {
        const a = points[i - 1] as Pt;
        const b = points[i] as Pt;
        cumulative[i] = (cumulative[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]);
        yield emit(
            1,
            `Cumulative length at V${i}: ${(cumulative[i] as number).toFixed(3)}.`,
            i - 1,
            {
                vertex: i,
                cumulative: cumulative[i] as number,
            },
        );
    }
    const total = cumulative[n - 1] as number;
    yield emit(2, `Total length L = ${total.toFixed(3)}.`, -1, { total });

    for (let k = 0; k < m; k += 1) {
        const target = m === 1 ? 0 : (k * total) / (m - 1);
        yield emit(3, `Sample ${k}: target distance s = ${target.toFixed(3)}.`, -1, { target });
        let lo = 0;
        let hi = n - 2;
        while (lo < hi) {
            const mid = Math.floor((lo + hi + 1) / 2);
            if ((cumulative[mid] as number) <= target) lo = mid;
            else hi = mid - 1;
        }
        yield emit(4, `Binary search places s in segment V${lo}V${lo + 1}.`, lo, { segment: lo });
        const segStart = cumulative[lo] as number;
        const segLen = (cumulative[lo + 1] as number) - segStart;
        const frac = segLen > 1e-12 ? (target - segStart) / segLen : 0;
        const a = points[lo] as Pt;
        const b = points[lo + 1] as Pt;
        const p: Pt = [a[0] + frac * (b[0] - a[0]), a[1] + frac * (b[1] - a[1])];
        samples.push(p);
        yield emit(
            5,
            `Interpolate at fraction ${frac.toFixed(3)}: (${p[0].toFixed(3)}, ${p[1].toFixed(3)}).`,
            lo,
            {
                sample: [p[0], p[1]],
                fraction: frac,
            },
        );
    }

    yield emit(6, `Done: ${m} samples evenly spaced along ${total.toFixed(3)} units.`, -1, {
        samples: samples.flatMap((p) => [p[0], p[1]]),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Walking a polyline at constant speed is not the same as stepping through its vertices: long edges eat more time than short ones. Accumulating edge lengths builds a ruler along the curve, and asking for a point at distance s becomes a lookup plus a linear interpolation inside one segment.",
        invariants: [
            "The cumulative array is nondecreasing and ends at the total length.",
            "Each target distance lies between the cumulative values of its segment's endpoints.",
            "The interpolated sample sits on the segment, at the requested fraction between its endpoints.",
        ],
        correctness:
            "Binary search finds the unique segment with cumulative[lo] <= s <= cumulative[lo+1] because the cumulative values are sorted. The fraction (s - cumulative[lo]) / segmentLength is in [0, 1], so the linear interpolation returns the point at exact arc length s. Since the targets are multiples of L/(m-1), consecutive samples are separated by L/(m-1) along the curve, and the first and last targets coincide with the endpoints.",
        complexityRationale:
            "Building the cumulative array costs one pass over n vertices. Each of the m samples does a binary search in O(log n) plus constant interpolation work, so the total is O(n + m log n). The cumulative array and the sample list take O(n + m) space.",
        uses: [
            "Animation along a path at constant speed",
            "Text and stroke layout on curves",
            "Resampling digitized traces before smoothing or matching",
        ],
        references: [
            "Farin, Curves and Surfaces for CAGD, Morgan Kaufmann",
            "Piegl and Tiller, The NURBS Book, Springer",
        ],
        workedExample:
            "A polyline has edges of length 1, 1, 3, 3, and 2, so L = 10. Asking for 5 samples gives targets 0, 2.5, 5, 7.5, and 10. The target 2.5 lies in the third edge, which starts at cumulative 2 and has length 3, so the sample is one sixth of the way along that edge. The five samples are therefore evenly spaced even though the vertices are not.",
    },
    id: "arc-length-parameterization",
    name: "Arc-Length Parameterization",
    category: "geometry",
    complexity: { time: "O(n + m log n)", space: "O(n + m)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 0],
            [1, 1],
            [4, 1],
            [4, 4],
            [6, 4],
        ],
        samples: 9,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from a polyline and a requested number of samples",
        "accumulate the cumulative length at every vertex",
        "the total length L is the last cumulative value",
        "for each target distance s = k * L / (m - 1)",
        "binary search for the segment containing s",
        "interpolate inside that segment to get the resampled point",
        "done: the samples are evenly spaced along the curve",
    ],
};

export default module;
