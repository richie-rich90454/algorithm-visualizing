/**
 * steiner-chain.ts - Steiner chain between two concentric circles
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Steiner chain is a ring of n circles, each tangent to two fixed circles and
 * to its two neighbors. When the two fixed circles are concentric with radii
 * R > r, every chain circle has radius rho = (R - r) / 2 and its center lies at
 * distance d = (R + r) / 2. The ring closes exactly when
 *
 *   sin(pi / n) = (R - r) / (R + r).
 *
 * Steiner's porism says that for the general non-concentric pair, if one chain
 * closes then every starting position closes. Inversion maps that pair to the
 * concentric case shown here.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Fixed circles are gray (idle); the chain circle under construction is
 *     YELLOW (comparing).
 *   - Finished chain circles are GREEN (sorted); neighbor tangencies are
 *     PURPLE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d + rho = R and d - rho = r, so every chain circle is tangent to both.
 *   - Adjacent centers are separated by 2 d sin(pi / n), which equals 2 rho
 *     exactly when the closure relation holds.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function clampNumber(value: number, lo: number, hi: number, fallback: number): number {
    if (!Number.isFinite(value)) {
        return fallback;
    }
    return Math.min(hi, Math.max(lo, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { outerRadius?: number; innerRadius?: number; count?: number } | null) ?? {};
    const outer = clampNumber(Number(task.outerRadius), 1, 10, 3);
    const inner = clampNumber(Number(task.innerRadius), 0.2, outer - 0.2, Math.min(1, outer - 0.4));
    const count = Math.round(clampNumber(Number(task.count), 3, 16, 6));

    const scale = 55;
    const rho = (outer - inner) / 2;
    const d = (outer + inner) / 2;
    const required = (outer - inner) / (outer + inner);
    const actual = Math.sin(Math.PI / count);
    const neighbor = 2 * d * Math.sin(Math.PI / count);

    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const circleOf = (id: string, label: string, center: Pt, radius: number, state: EntityState): VisualEntity => ({
        id,
        type: "node",
        label,
        value: radius,
        state,
        x: center[0] * scale,
        y: -center[1] * scale,
        width: 2 * radius * scale,
        height: 2 * radius * scale,
        metadata: { cx: Number(center[0].toFixed(6)), cy: Number(center[1].toFixed(6)), radius: Number(radius.toFixed(6)) },
    });
    const edgeOf = (id: string, source: string, target: string, state: EntityState, label = ""): VisualEdge => ({
        id,
        sourceId: source,
        targetId: target,
        label,
        state,
        directed: false,
    });
    const snapshot = (line: number, description: string, meta: Record<string, number | string | number[]> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    nodes.push(circleOf("outer", "R", [0, 0], outer, "idle"));
    nodes.push(circleOf("inner", "r", [0, 0], inner, "idle"));
    yield snapshot(0, `Two concentric circles: outer R = ${outer}, inner r = ${inner}.`, { outer, inner });

    nodes.push(circleOf("probe-rho", "rho", [d, 0], rho, "comparing"));
    yield snapshot(1, `Chain radius rho = (R - r) / 2 = ${rho.toFixed(4)}.`, { rho: Number(rho.toFixed(6)) });

    nodes.push(circleOf("probe-d", "d", [0, 0], 0.12, "comparing"));
    edges.push(edgeOf("radius-probe", "probe-d", "probe-rho", "active"));
    yield snapshot(2, `Chain center distance d = (R + r) / 2 = ${d.toFixed(4)}.`, { d: Number(d.toFixed(6)) });

    yield snapshot(
        3,
        `Closure needs sin(pi/${count}) = ${actual.toFixed(6)} to equal (R - r)/(R + r) = ${required.toFixed(6)}; gap ${Math.abs(actual - required).toFixed(6)}.`,
        {
            required: Number(required.toFixed(6)),
            actual: Number(actual.toFixed(6)),
            gap: Number(Math.abs(actual - required).toFixed(6)),
        },
    );

    for (let k = 0; k < count; k += 1) {
        const angle = (2 * Math.PI * k) / count;
        const center: Pt = [d * Math.cos(angle), d * Math.sin(angle)];
        nodes.push({
            id: `center-${k}`,
            type: "node",
            label: String(k),
            value: k,
            state: "comparing",
            x: center[0] * scale,
            y: -center[1] * scale,
            width: 0,
            height: 0,
            metadata: { cx: Number(center[0].toFixed(6)), cy: Number(center[1].toFixed(6)), angle: Number(angle.toFixed(6)) },
        });
        edges.push(edgeOf(`spoke-${k}`, "probe-d", `center-${k}`, "active"));
        yield snapshot(4, `k = ${k}: center at angle ${(angle * 180 / Math.PI).toFixed(1)} degrees, distance d from the common center.`, {
            k,
            angle: Number(angle.toFixed(6)),
        });

        nodes.push(circleOf(`chain-${k}`, String(k), center, rho, "sorted"));
        yield snapshot(5, `Draw chain circle ${k} with radius ${rho.toFixed(4)}.`, { k, rho: Number(rho.toFixed(6)) });
    }

    for (let k = 0; k < count; k += 1) {
        edges.push(edgeOf(`link-${k}`, `chain-${k}`, `chain-${(k + 1) % count}`, "path"));
    }
    const outerGap = Math.abs(d + rho - outer);
    const innerGap = Math.abs(d - rho - inner);
    const neighborGap = Math.abs(neighbor - 2 * rho);
    yield snapshot(
        6,
        `Tangency check: outer gap ${outerGap.toFixed(6)}, inner gap ${innerGap.toFixed(6)}, neighbor gap ${neighborGap.toFixed(6)}.`,
        {
            outerGap: Number(outerGap.toFixed(9)),
            innerGap: Number(innerGap.toFixed(9)),
            neighborGap: Number(neighborGap.toFixed(9)),
        },
    );

    yield snapshot(7, `Done: ${count} circles close the chain when the closure relation holds; Steiner's porism makes the start position irrelevant.`, {
        count,
        closes: Math.abs(actual - required) < 1e-9 ? 1 : 0,
    });
}

const module: AlgorithmModule = {
    id: "steiner-chain",
    name: "Steiner Chain",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { outerRadius: 3, innerRadius: 1, count: 6 },
    visualType: "point",
    run,
    pseudocode: [
        "set up two concentric circles with radii R and r, R > r",
        "each chain circle has radius rho = (R - r) / 2",
        "each chain center sits at distance d = (R + r) / 2",
        "the chain closes when sin(pi/n) = (R - r) / (R + r)",
        "for k = 0 to n-1 place center k at angle 2*pi*k/n",
        "draw circle k with radius rho",
        "check tangency: d = R - rho = r + rho and neighbor distance 2*rho",
        "done: the chain closes after n steps",
    ],
    education: {
        intuition:
            "Two nested circles leave an annular gap. Fill it with a ring of equal circles each touching both walls. The circles can only be spaced so far apart, so the ring closes only for a special ratio of radii. Inversion in a suitable circle turns any two nonintersecting circles into concentric ones, which is why a chain that closes once closes from every starting position.",
        invariants: [
            "Every chain circle is tangent to both fixed circles: d + rho = R and d - rho = r.",
            "Adjacent chain centers are separated by 2 d sin(pi/n).",
            "The chain closes after n steps because n * (2 pi / n) = 2 pi.",
        ],
        correctness:
            "Tangency to the outer circle gives d + rho = R and tangency to the inner gives d - rho = r, so rho and d are forced. Two neighboring chain circles are tangent exactly when the chord between their centers equals 2 rho. The chord is 2 d sin(pi/n), which equals (R + r) sin(pi/n). Setting that equal to R - r gives the closure relation. When it holds, each step advances by the same angle and the n-th step returns to the start.",
        complexityRationale:
            "One pass over the n chain circles, each needing constant arithmetic and one entity, so time and space are both O(n).",
        uses: [
            "Circle packing and the design of tangent-circle patterns",
            "A concrete demonstration of inversive geometry",
            "Steiner's porism and classical triangle-circle configurations",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America (1967)",
            "Ogilvy, Excursions in Geometry, Oxford University Press (1969)",
            "Weisstein, MathWorld entry on Steiner chains",
        ],
        workedExample:
            "With R = 3, r = 1, and n = 6: rho = 1 and d = 2, while sin(pi/6) = 0.5 equals (3-1)/(3+1). The six centers form a regular hexagon of side 2, exactly 2 rho, so every neighbor pair is tangent and the chain closes.",
    },
};

export default module;
