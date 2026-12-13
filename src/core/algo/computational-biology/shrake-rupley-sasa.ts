/**
 * shrake-rupley-sasa.ts - Shrake-Rupley Solvent-Accessible Surface Area
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The solvent-accessible surface is the boundary traced by the center of a
 * probe sphere (a solvent molecule) as it rolls over a molecule. Shrake and
 * Rupley approximate it by sampling: expand every atom's radius by the probe,
 * scatter n test points over each expanded sphere, and keep a point only if no
 * other expanded atom contains it. The fraction of surviving points estimates
 * the exposed fraction of that sphere, so
 *
 *   area_i = 4 pi (r_i + probe)^2 * (accessible_i / n)
 *
 * and the total SASA is the sum over atoms. Points are placed on a Fibonacci
 * (golden-spiral) lattice, which is deterministic and roughly uniform.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A^2 · n) for A atoms and n points per sphere
 *   Space: O(A) for the per-atom counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per atom, labeled by its accessible point count.
 *   - The atom under test is YELLOW (comparing); tested atoms are GREEN.
 *   - meta carries the per-atom areas, the buried counts, and the total.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Atom {
    x: number;
    y: number;
    z: number;
    radius: number;
}

interface Task {
    atoms?: Array<Partial<Atom>>;
    probe?: number;
    points?: number;
}

const DEFAULT_ATOMS: Atom[] = [
    { x: 0, y: 0, z: 0, radius: 1.5 },
    { x: 2.2, y: 0, z: 0, radius: 1.2 },
    { x: 1.0, y: 1.8, z: 0.4, radius: 1.0 },
];

const DEFAULT_PROBE = 1.4;
const DEFAULT_POINTS = 24;

function normalize(input: unknown): { atoms: Atom[]; probe: number; points: number } {
    const task = (input as Task | null) ?? {};
    const atoms: Atom[] = [];
    if (Array.isArray(task.atoms)) {
        for (const raw of task.atoms.slice(0, 8)) {
            const x = Number(raw?.x);
            const y = Number(raw?.y);
            const z = Number(raw?.z);
            const radius = Number(raw?.radius);
            if (![x, y, z, radius].every((value) => Number.isFinite(value))) continue;
            atoms.push({ x, y, z, radius: Math.max(0.1, Math.min(10, radius)) });
        }
    }
    if (atoms.length === 0) atoms.push(...DEFAULT_ATOMS.map((atom) => ({ ...atom })));
    const probe = Number.isFinite(task.probe) ? Math.max(0, Math.min(5, Number(task.probe))) : DEFAULT_PROBE;
    const points = Number.isFinite(task.points)
        ? Math.max(4, Math.min(256, Math.floor(Number(task.points))))
        : DEFAULT_POINTS;
    return { atoms, probe, points };
}

/** Uniform points on the unit sphere from a Fibonacci lattice. */
function spherePoints(n: number): Array<[number, number, number]> {
    const points: Array<[number, number, number]> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let k = 0; k < n; k += 1) {
        const z = 1 - (2 * (k + 0.5)) / n;
        const ring = Math.sqrt(Math.max(0, 1 - z * z));
        const theta = golden * k;
        points.push([ring * Math.cos(theta), ring * Math.sin(theta), z]);
    }
    return points;
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { atoms, probe, points } = normalize(input);
    const expanded = atoms.map((atom) => atom.radius + probe);
    const unit = spherePoints(points);
    const accessible = new Array<number>(atoms.length).fill(0);
    const areas = new Array<number>(atoms.length).fill(0);
    let total = 0;
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = atoms.map((atom, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `atom-${index}`,
                type: "cell" as const,
                label: `A${index} ${accessible[index] ?? 0}/${points}`,
                value: accessible[index] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: areas[index] ?? 0,
                metadata: { index, radius: atom.radius, expanded: expanded[index] ?? 0 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                probe,
                points,
                atomCount: atoms.length,
                current,
                accessible: [...accessible],
                areas: areas.map(round6),
                totalArea: round6(total),
                ...extra,
            },
        };
    };

    yield frame(`Read ${atoms.length} atom(s), probe radius ${probe}, and ${points} points per sphere.`, 0);

    for (let i = 0; i < atoms.length; i += 1) {
        const atom = atoms[i] as Atom;
        const radius = expanded[i] as number;
        current = i;
        yield frame(`Process atom ${i} at (${atom.x}, ${atom.y}, ${atom.z}).`, 1, { atom: i });

        yield frame(`Expand its radius by the probe: ${atom.radius} + ${probe} = ${radius}.`, 2, {
            atom: i,
            expandedRadius: round6(radius),
        });

        yield frame(`Generate ${points} test points on the sphere of radius ${radius}.`, 3, { atom: i });

        const buried = new Array<boolean>(points).fill(false);
        let buriedCount = 0;
        let compared = 0;
        for (let j = 0; j < atoms.length; j += 1) {
            if (j === i) continue;
            const other = atoms[j] as Atom;
            const otherRadius = expanded[j] as number;
            let newlyBuried = 0;
            for (let k = 0; k < points; k += 1) {
                if (buried[k]) continue;
                const direction = unit[k] as [number, number, number];
                const px = atom.x + direction[0] * radius;
                const py = atom.y + direction[1] * radius;
                const pz = atom.z + direction[2] * radius;
                const dx = px - other.x;
                const dy = py - other.y;
                const dz = pz - other.z;
                if (dx * dx + dy * dy + dz * dz < otherRadius * otherRadius) {
                    buried[k] = true;
                    buriedCount += 1;
                    newlyBuried += 1;
                }
            }
            compared += 1;
            yield frame(
                `Against atom ${j}: ${newlyBuried} new point(s) buried; ${buriedCount} of ${points} buried so far.`,
                4,
                { atom: i, neighbor: j, newlyBuried, buried: buriedCount },
            );
        }
        if (compared === 0) {
            yield frame("No other atoms exist, so every test point is accessible.", 4, {
                atom: i,
                buried: 0,
            });
        }

        accessible[i] = points - buriedCount;
        areas[i] = 4 * Math.PI * radius * radius * ((accessible[i] as number) / points);
        yield frame(
            `Area of atom ${i} = 4 pi ${radius.toFixed(3)}^2 * ${accessible[i]}/${points} = ${(areas[i] as number).toFixed(4)}.`,
            5,
            { atom: i, area: round6(areas[i] as number) },
        );

        total += areas[i] as number;
        yield frame(`Running total SASA is ${total.toFixed(4)}.`, 6, { totalArea: round6(total) });
    }

    current = -1;
    yield frame(
        `Done: total solvent-accessible surface area is ${total.toFixed(4)} over ${atoms.length} atom(s).`,
        7,
        { totalArea: round6(total) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine rolling a ball of water over a protein. The surface swept out by the ball's center is the solvent-accessible surface. Instead of tracing it exactly, sample points on each inflated atom and throw away the ones swallowed by a neighbor. What is left is proportional to the exposed area, and summing over atoms gives the total surface the solvent can touch.",
        invariants: [
            "The accessible count of an atom never exceeds the number of sample points.",
            "A point is counted once even if several neighbors bury it.",
            "Each atom's area is at most 4 pi times its expanded radius squared.",
            "The total area equals the sum of the per-atom areas.",
        ],
        correctness:
            "A sample point on atom i's expanded sphere lies on the accessible surface exactly when it is outside every other expanded sphere. The scan tests each point against each neighbor and marks it buried at the first hit, so the survivors are precisely the exposed points. The fraction of survivors times the sphere area is the Monte Carlo estimate of the exposed area, and the Fibonacci lattice makes that estimate deterministic and evenly spread rather than clustered at the poles.",
        complexityRationale:
            "For each of A atoms we test n points against at most A - 1 neighbors, giving O(A^2 · n) distance computations. Only fixed-size counters per atom are retained, so the space is O(A) apart from the emitted frames.",
        uses: [
            "Estimating buried versus exposed surface in protein structures",
            "Scoring docking poses by buried hydrophobic area",
            "Predicting solubility and aggregation propensity",
            "Computing per-residue exposure for binding-site detection",
        ],
        references: [
            "A. Shrake and J. A. Rupley, Environment and exposure to solvent of protein atoms, Journal of Molecular Biology, 1973",
            "B. Lee and F. M. Richards, The interpretation of protein structures: estimation of static accessibility, Journal of Molecular Biology, 1971",
            "F. Eisenhaber et al., The double cubic lattice method for efficient numerical integration of molecular surface areas, Journal of Computational Chemistry, 1995",
        ],
        workedExample:
            "A lone atom of radius 1.5 with a probe of 1.4 has expanded radius 2.9, so its area is 4 pi (2.9)^2 ≈ 105.68. Adding a second atom that covers half of its sample points halves that area, and an atom whose expanded sphere sits entirely inside a larger neighbor keeps zero accessible points and contributes nothing.",
    },
    id: "shrake-rupley-sasa",
    name: "Shrake-Rupley SASA",
    category: "computational-biology",
    complexity: { time: "O(A^2 · n)", space: "O(A)" },
    defaultInput: {
        atoms: DEFAULT_ATOMS.map((atom) => ({ ...atom })),
        probe: DEFAULT_PROBE,
        points: DEFAULT_POINTS,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the atoms (center, radius), the probe radius, and the points per sphere n",
        "for each atom i",
        "  expand its radius by the probe: R_i <- r_i + probe",
        "  generate n test points on the sphere of radius R_i",
        "  count the points that are not inside any other expanded atom j",
        "  area_i <- 4 pi R_i^2 * (accessible_i / n)",
        "  add area_i to the running total",
        "done: report the per-atom areas and the total solvent-accessible area",
    ],
};

export default module;
