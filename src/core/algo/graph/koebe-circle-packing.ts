/**
 * koebe-circle-packing.ts – Koebe-Andreev-Thurston Circle Packing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The circle packing theorem says every planar graph can be drawn as a set of
 * tangent circles, one per vertex, with circles touching exactly along edges.
 * For a triangulation with a fixed outer triangle the packing is unique up to
 * Mobius transformation, and the radii satisfy a simple local condition: the
 * angles of the incident triangles around each interior vertex sum to 2 pi.
 * This module solves for the radii by Gauss-Seidel bisection on that angle
 * sum, then places centers by minimizing the tangency error
 * (distance - (r_u + r_v))^2 with gradient descent while the outer triangle
 * stays fixed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps · V^2) for the angle sums plus O(iterations · E) placement
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Outer vertices are PURPLE (pivot) and stay fixed.
 *   - Interior vertices are ORANGE (visited) while their radius changes.
 *   - The settled packing is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "E", "F"],
    B: ["A", "C", "D", "F"],
    C: ["A", "B", "D", "E"],
    D: ["B", "C", "E", "F"],
    E: ["A", "C", "D", "F"],
    F: ["A", "B", "D", "E"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const neighbors = new Map(labels.map((label) => [label, new Set(adjacency[label] ?? [])]));

    // Pick the lexicographically first triangle as the outer face.
    let outer: [string, string, string] | null = null;
    for (let i = 0; i < labels.length && !outer; i += 1) {
        for (let j = i + 1; j < labels.length && !outer; j += 1) {
            for (let k = j + 1; k < labels.length; k += 1) {
                const a = labels[i] as string;
                const b = labels[j] as string;
                const c = labels[k] as string;
                if (
                    neighbors.get(a)?.has(b) &&
                    neighbors.get(b)?.has(c) &&
                    neighbors.get(a)?.has(c)
                ) {
                    outer = [a, b, c];
                    break;
                }
            }
        }
    }
    if (!outer) {
        outer = [labels[0] ?? "A", labels[1] ?? "B", labels[2] ?? "C"];
    }
    const outerSet = new Set(outer);
    const interior = labels.filter((label) => !outerSet.has(label));
    const radius = new Map<string, number>(labels.map((label) => [label, 1]));
    const position = new Map<string, Point>();
    labels.forEach((label, index) => {
        const angle = (2 * Math.PI * index) / Math.max(1, labels.length);
        position.set(label, { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) });
    });

    const pairs: Array<[string, string]> = [];
    for (const u of labels) for (const v of adjacency[u] ?? []) if (u < v) pairs.push([u, v]);

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => {
            const p = position.get(node.label) ?? { x: 0, y: 0 };
            return {
                ...node,
                state: states.get(node.label) ?? (outerSet.has(node.label) ? "pivot" : "visited"),
                x: p.x,
                y: p.y,
                metadata: {
                    label: node.label,
                    radius: Number((radius.get(node.label) ?? 0).toFixed(4)),
                },
            };
        }),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const radiusText = () =>
        labels.map((label) => `${label}:${(radius.get(label) ?? 0).toFixed(4)}`).join(",");
    const tangencyError = () => {
        let worst = 0;
        for (const [u, v] of pairs) {
            const pu = position.get(u) as Point;
            const pv = position.get(v) as Point;
            const distance = Math.hypot(pu.x - pv.x, pu.y - pv.y);
            worst = Math.max(
                worst,
                Math.abs(distance - ((radius.get(u) ?? 0) + (radius.get(v) ?? 0))),
            );
        }
        return worst;
    };

    // Angle at v in the triangle (v, u, w), given the current radii.
    const angleAt = (v: string, u: string, w: string, rv: number): number => {
        const ru = radius.get(u) ?? 1;
        const rw = radius.get(w) ?? 1;
        const a = ru + rv;
        const b = rw + rv;
        const c = ru + rw;
        const cosine = (a * a + b * b - c * c) / (2 * a * b);
        return Math.acos(Math.max(-1, Math.min(1, cosine)));
    };
    const angleSum = (v: string, rv: number): number => {
        const list = [...(neighbors.get(v) ?? [])];
        let sum = 0;
        for (let i = 0; i < list.length; i += 1) {
            for (let j = i + 1; j < list.length; j += 1) {
                const u = list[i] as string;
                const w = list[j] as string;
                if (!neighbors.get(u)?.has(w)) continue;
                sum += angleAt(v, u, w, rv);
            }
        }
        return sum;
    };

    if (labels.length === 0) {
        yield snapshot("Empty graph - there is nothing to pack.", 0, new Map(), { circles: 0 });
        return;
    }

    yield snapshot("Fix the outer face as a triangle and start with unit circles.", 0, new Map(), {
        outer: outer.join(","),
        interior: interior.length,
        radii: radiusText(),
    });
    step += 1;

    yield snapshot("Every interior radius starts at 1.", 1, new Map(), {
        radii: radiusText(),
        interior: interior.join(","),
    });
    step += 1;

    let maxChange = 1;
    let sweeps = 0;
    while (maxChange > 1e-10 && sweeps < 100) {
        sweeps += 1;
        maxChange = 0;
        for (const v of interior) {
            const target = 2 * Math.PI;
            let low = 1e-4;
            let high = 1;
            while (angleSum(v, high) > target && high < 1e9) high *= 2;
            for (let iteration = 0; iteration < 60; iteration += 1) {
                const mid = (low + high) / 2;
                if (angleSum(v, mid) > target) low = mid;
                else high = mid;
            }
            const next = (low + high) / 2;
            maxChange = Math.max(maxChange, Math.abs(next - (radius.get(v) ?? 1)));
            radius.set(v, next);
        }
        if (sweeps === 1 || sweeps % 5 === 0 || maxChange <= 1e-10) {
            const states = new Map<string, EntityState>(
                interior.map((label) => [label, "visited"]),
            );
            yield snapshot(
                `Sweep ${sweeps}: adjust interior radii so each angle sum is 2 pi (max change ${maxChange.toExponential(2)}).`,
                sweeps === 1 ? 2 : 3,
                states,
                { sweep: sweeps, maxChange, radii: radiusText() },
            );
            step += 1;
        }
    }

    // Place the outer triangle exactly.
    const [oa, ob, oc] = outer;
    const ra = radius.get(oa) ?? 1;
    const rb = radius.get(ob) ?? 1;
    const rc = radius.get(oc) ?? 1;
    const dab = ra + rb;
    const dac = ra + rc;
    const dbc = rb + rc;
    position.set(oa, { x: 0, y: 0 });
    position.set(ob, { x: dab, y: 0 });
    const cx = (dac * dac + dab * dab - dbc * dbc) / (2 * dab);
    position.set(oc, { x: cx, y: Math.sqrt(Math.max(0, dac * dac - cx * cx)) });

    // Interior starting guess: the centroid plus a tiny deterministic circle.
    const centroid: Point = {
        x:
            ((position.get(oa) as Point).x +
                (position.get(ob) as Point).x +
                (position.get(oc) as Point).x) /
            3,
        y:
            ((position.get(oa) as Point).y +
                (position.get(ob) as Point).y +
                (position.get(oc) as Point).y) /
            3,
    };
    interior.forEach((label, index) => {
        const angle = (2 * Math.PI * index) / Math.max(1, interior.length);
        position.set(label, {
            x: centroid.x + 0.05 * Math.cos(angle),
            y: centroid.y + 0.05 * Math.sin(angle),
        });
    });

    const totalIterations = 1500;
    const sampleEvery = 300;
    for (let iteration = 0; iteration < totalIterations; iteration += 1) {
        const force = new Map<string, Point>(interior.map((label) => [label, { x: 0, y: 0 }]));
        for (const [u, v] of pairs) {
            const pu = position.get(u) as Point;
            const pv = position.get(v) as Point;
            const dx = pu.x - pv.x;
            const dy = pu.y - pv.y;
            const distance = Math.max(1e-6, Math.hypot(dx, dy));
            const error = distance - ((radius.get(u) ?? 0) + (radius.get(v) ?? 0));
            const ux = dx / distance;
            const uy = dy / distance;
            const fu = force.get(u);
            const fv = force.get(v);
            if (fu) {
                fu.x += error * ux;
                fu.y += error * uy;
            }
            if (fv) {
                fv.x -= error * ux;
                fv.y -= error * uy;
            }
        }
        const stepSize = 0.1 * (1 - iteration / totalIterations) + 0.01;
        for (const label of interior) {
            const p = position.get(label) as Point;
            const f = force.get(label) as Point;
            p.x -= stepSize * f.x;
            p.y -= stepSize * f.y;
        }
        if ((iteration + 1) % sampleEvery === 0) {
            yield snapshot(
                `Placement step ${iteration + 1}: worst tangency error ${tangencyError().toFixed(4)}.`,
                4,
                new Map(interior.map((label) => [label, "comparing" as EntityState])),
                {
                    iteration: iteration + 1,
                    tangencyError: Number(tangencyError().toFixed(4)),
                    radii: radiusText(),
                },
            );
            step += 1;
        }
    }

    yield snapshot(
        `Packing complete: ${labels.length} circles, worst tangency error ${tangencyError().toFixed(4)}.`,
        5,
        new Map(labels.map((label) => [label, "sorted" as EntityState])),
        {
            radii: radiusText(),
            tangencyError: Number(tangencyError().toFixed(4)),
            positions: labels
                .map((label) => {
                    const p = position.get(label) as Point;
                    return `${label}:${p.x.toFixed(3)},${p.y.toFixed(3)}`;
                })
                .join(";"),
            sweeps,
        },
    );
}

const module: AlgorithmModule = {
    id: "koebe-circle-packing",
    name: "Koebe Circle Packing",
    category: "graph",
    complexity: { time: "O(sweeps · V^2 + iterations · E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "fix the outer face as a triangle with unit circles",
        "initialize every interior radius to 1",
        "repeat until the radii stop changing:",
        "  for each interior vertex, bisect its radius so the angles around it sum to 2 pi",
        "place the outer triangle, then relax interior centers to satisfy d(u,v) = r(u) + r(v)",
        "done: the circles touch along every edge and do not overlap",
    ],
    education: {
        intuition:
            "Imagine replacing each vertex by a disk and each edge by a touching point. For a triangulation the disks fill the plane locally: around an interior vertex the triangle angles must add up to a full turn. That angle condition determines the radii, and once the radii are right the centers are forced. Solving it is a fixed-point problem, which is why the module alternates between adjusting radii and relaxing centers.",
        invariants: [
            "The three outer radii stay fixed at 1 throughout.",
            "At every interior vertex the incident triangle angles are driven toward 2 pi.",
            "Centers of adjacent circles are pulled toward distance r(u) + r(v).",
        ],
        correctness:
            "For a triangulation, the angle sum at a vertex is continuous and strictly decreasing in its own radius while the others are fixed, so bisection finds the unique radius making the sum 2 pi. The circle packing theorem (Koebe, Andreev, Thurston) guarantees that this system has a solution and that the resulting tangency graph is the input graph. Gradient descent on the squared tangency error then converges to that placement because the outer triangle removes the translational and rotational freedom.",
        complexityRationale:
            "Each radius sweep performs a bisection per interior vertex; one angle sum touches O(V) triangles and O(E) edges, and 60 bisection steps make a sweep O(V * 60 * (V + E)), reported conservatively as O(V^2). The placement runs a fixed number of iterations, each O(E). The adjacency, radii, and position maps use O(V + E) space.",
        uses: [
            "Straight-line planar drawing without crossings",
            "Graph embedding and mesh parameterization",
            "Illustrating the Koebe-Andreev-Thurston theorem",
        ],
        references: [
            "Koebe, Kontaktprobleme der konformen Abbildung, 1936",
            "Andreev, On Convex Polyhedra in Lobachevsky Spaces, 1970",
            "Thurston, The Finite Riemann Mapping Theorem, 1985",
            "Collins and Stephenson, A Circle Packing Algorithm, 2003",
        ],
        workedExample:
            "For a tetrahedron with outer triangle A, B, C and interior D, the four circles are mutually tangent. Descartes' theorem for curvatures with three equal outer curvatures 1 gives the inner curvature 3 + 2*sqrt(3), so the inner radius is about 0.1547. The angle sum at D is then exactly 2 pi, and the outer triangle has side 2 while D sits at its center.",
    },
};

export default module;
