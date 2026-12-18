/**
 * diffusion-limited-aggregation.ts - Diffusion-limited aggregation (DLA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Particles perform random walks on a square lattice until they touch an
 * existing cluster, where they freeze. Growing the cluster this way produces
 * a branched, dendritic shape with a fractal dimension near 1.71 in two
 * dimensions. The algorithm is the standard model for electrodeposition,
 * bacterial growth, and aerosol aggregation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(particles * walk length)
 *   Space: O(particles)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Frozen cluster particles are GREEN (sorted); the newest is PINK.
 *   - The moving walker is YELLOW (comparing).
 *   - Restarts are reported in the caption and the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The cluster stays connected to the seed.
 *   - Every attached particle touches the cluster at the moment it freezes.
 *   - The same seed always produces the same cluster.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    particles?: number;
    launchRadius?: number;
    seed?: number;
}

type Cell = [number, number];

/** The four lattice directions, in a fixed order for determinism. */
const DIRECTIONS: Cell[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

/**
 * The DLA generator.
 *
 * @param input `{ particles, launchRadius, seed }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const particleCount = Math.max(1, Math.min(120, Math.round(task.particles ?? 30)));
    const launchRadius = Math.max(4, Math.min(40, Math.round(task.launchRadius ?? 12)));
    const killRadius = launchRadius * 2.5;
    let randomState = (task.seed ?? 12345) >>> 0;
    const random = (): number => {
        randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
        return randomState / 4294967296;
    };

    const cluster: Cell[] = [[0, 0]];
    const occupied = new Set<string>(["0,0"]);
    let walker: Cell | null = null;
    let newest: Cell | null = null;
    let restarts = 0;
    let step = 0;

    const key = (cell: Cell): string => `${cell[0]},${cell[1]}`;
    const touches = (cell: Cell): boolean =>
        DIRECTIONS.some(([dx, dy]) => occupied.has(`${cell[0] + dx},${cell[1] + dy}`));

    const makeEntities = (): VisualEntity[] => {
        const entities: VisualEntity[] = cluster.map((cell, index) => ({
            id: `c-${cell[0]}-${cell[1]}`,
            type: "node" as const,
            label: index === 0 ? "S" : "",
            value: [cell[0], cell[1]],
            state:
                newest && newest[0] === cell[0] && newest[1] === cell[1] ? "highlight" : "sorted",
            x: cell[0] * 15,
            y: -cell[1] * 15,
            width: 0,
            height: 0,
            metadata: { kind: "cluster", index, x: cell[0], y: cell[1] },
        }));
        if (walker) {
            entities.push({
                id: "walker",
                type: "node" as const,
                label: "W",
                value: [walker[0], walker[1]],
                state: "comparing",
                x: walker[0] * 15,
                y: -walker[1] * 15,
                width: 0,
                height: 0,
                metadata: { kind: "walker", x: walker[0], y: walker[1] },
            });
        }
        return entities;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            clusterSize: cluster.length,
            walkerX: walker ? walker[0] : 0,
            walkerY: walker ? walker[1] : 0,
            restarts,
            seed: (task.seed ?? 12345) >>> 0,
            ...extra,
        },
    });

    yield frame(0, "Seed the cluster with one frozen particle at the center.");

    for (let particle = 0; particle < particleCount; particle += 1) {
        const angle = random() * 2 * Math.PI;
        const start: Cell = [
            Math.round(launchRadius * Math.cos(angle)),
            Math.round(launchRadius * Math.sin(angle)),
        ];
        walker = occupied.has(key(start)) ? [launchRadius, 0] : start;
        yield frame(
            1,
            `Launch direction ${angle.toFixed(3)} radians for particle ${particle + 1}.`,
            {
                particle: particle + 1,
                angle,
            },
        );
        yield frame(1, `Walker starts at (${walker[0]}, ${walker[1]}) and begins to diffuse.`);

        let steps = 0;
        let walkFrames = 0;
        let boundsChecked = false;
        for (;;) {
            const [dx, dy] = DIRECTIONS[Math.floor(random() * 4)] as Cell;
            walker = [walker[0] + dx, walker[1] + dy];
            steps += 1;
            const distance = Math.hypot(walker[0], walker[1]);

            // shortcut: a 50k-step cap keeps a pathological seed finite;
            // upgrade to an unbounded walk for research-grade statistics.
            if (steps > 50000) {
                let parked: Cell | null = null;
                for (const cell of cluster) {
                    for (const [nx, ny] of DIRECTIONS) {
                        const candidate: Cell = [cell[0] + nx, cell[1] + ny];
                        if (!occupied.has(key(candidate))) {
                            parked = candidate;
                            break;
                        }
                    }
                    if (parked) break;
                }
                if (parked) {
                    cluster.push(parked);
                    occupied.add(key(parked));
                    newest = parked;
                    walker = parked;
                }
                yield frame(5, "Step cap reached; the walker is parked on an empty neighbor.", {
                    particle: particle + 1,
                    steps,
                    capped: true,
                });
                break;
            }

            if (occupied.has(key(walker))) {
                restarts += 1;
                const relaunch = random() * 2 * Math.PI;
                walker = [
                    Math.round(launchRadius * Math.cos(relaunch)),
                    Math.round(launchRadius * Math.sin(relaunch)),
                ];
                yield frame(
                    4,
                    "Walker entered an occupied cell; restarting on the launch circle.",
                    {
                        particle: particle + 1,
                        restarts,
                    },
                );
                continue;
            }

            if (distance > killRadius) {
                restarts += 1;
                const relaunch = random() * 2 * Math.PI;
                walker = [
                    Math.round(launchRadius * Math.cos(relaunch)),
                    Math.round(launchRadius * Math.sin(relaunch)),
                ];
                boundsChecked = true;
                yield frame(
                    4,
                    `Walker strayed past the kill radius ${killRadius.toFixed(1)} and restarts on the launch circle.`,
                    { particle: particle + 1, restarts },
                );
                continue;
            }

            if (!boundsChecked && steps >= 15) {
                boundsChecked = true;
                yield frame(
                    4,
                    `Bounds check: distance ${distance.toFixed(2)} is inside the kill radius ${killRadius.toFixed(1)}.`,
                    { particle: particle + 1 },
                );
            }

            if (walkFrames < 3 && steps % 30 === 0) {
                walkFrames += 1;
                yield frame(2, `Random step ${steps}: walker at (${walker[0]}, ${walker[1]}).`, {
                    particle: particle + 1,
                    steps,
                });
            }

            if (touches(walker)) {
                const frozen: Cell = [walker[0], walker[1]];
                cluster.push(frozen);
                occupied.add(key(frozen));
                newest = frozen;
                yield frame(
                    5,
                    `Walker at (${frozen[0]}, ${frozen[1]}) touches the cluster and freezes.`,
                    { particle: particle + 1, steps },
                );
                break;
            }
        }

        yield frame(
            3,
            `Particle ${particle + 1} attached; repeat until ${particleCount} particles are placed.`,
            {
                particle: particle + 1,
            },
        );
    }

    walker = null;
    newest = null;
    yield frame(
        6,
        `Cluster complete with ${cluster.length} particles and ${restarts} restart(s).`,
        {
            bounds: cluster.reduce<[number, number, number, number]>(
                (box, cell) => [
                    Math.min(box[0], cell[0]),
                    Math.max(box[1], cell[0]),
                    Math.min(box[2], cell[1]),
                    Math.max(box[3], cell[1]),
                ],
                [0, 0, 0, 0],
            ),
        },
    );
}

/** The DLA module, registered with the engine. */
const module: AlgorithmModule = {
    id: "diffusion-limited-aggregation",
    name: "Diffusion-Limited Aggregation",
    category: "geometry",
    complexity: { time: "O(particles * walk length)", space: "O(particles)" },
    defaultInput: { particles: 30, launchRadius: 12, seed: 12345 },
    visualType: "point",
    run,
    pseudocode: [
        "seed the cluster with one particle at the center",
        "choose a launch direction and place a walker there",
        "move the walker one lattice step in a random direction",
        "repeat for the requested number of particles: diffuse the walker",
        "restart the walker if it strays past the kill radius",
        "if the walker touches the cluster, freeze it there",
        "done: the cluster is the set of frozen particles",
    ],
    education: {
        intuition:
            "A particle wanders at random until it bumps into something sticky, then it stops. Because branches stick out farther than flat sides, they capture wanderers more often, which is why the cluster grows into a sparse, coral-like tree instead of a compact blob. The only ingredients are random motion and a sticking rule.",
        invariants: [
            "The cluster is connected to the seed through lattice neighbors.",
            "A particle is added only when it is adjacent to the existing cluster.",
            "The pseudo-random stream is fully determined by the seed, so a run is reproducible.",
        ],
        correctness:
            "Each walker performs a random walk, and the first time it occupies a cell with a frozen neighbor it is frozen there. That preserves connectivity because the new particle is adjacent to an old one. Restarting a walker that leaves the kill radius does not change the statistics of the aggregation as long as the launch circle lies outside the cluster, because the walk is memoryless and the cluster is radially bounded. The loop terminates in practice because the cluster is finite and the walk is recurrent in two dimensions.",
        complexityRationale:
            "Every particle costs the number of steps its walk takes before sticking; the mean walk length grows with the cluster radius but stays finite for a bounded cluster, giving O(particles * walk length) time. The occupied set and cluster array hold one entry per particle, so space is O(particles).",
        uses: [
            "Modeling electrodeposition and dielectric breakdown",
            "Simulating aerosol and colloid aggregation",
            "Generating organic textures and terrain masks",
            "Studying fractal growth and scaling exponents",
        ],
        references: [
            "Witten, T. A. and Sander, L. M., 'Diffusion-limited aggregation, a kinetic critical phenomenon', Physical Review Letters 47, 1981",
            "Meakin, P., 'Diffusion-controlled cluster formation in 2-6-dimensional space', Physical Review A, 1983",
            "Feder, J., Fractals, Plenum Press, 1988",
        ],
        workedExample:
            "With the seed at (0, 0) and a launch radius of 12, the first walker wanders until it reaches a cell adjacent to the origin, for example (1, 0), and freezes there. The next walker is more likely to hit the exposed tip (2, 0) than the sheltered side, so the cluster grows into an arm. Repeating this a few dozen times produces the characteristic branching shape.",
    },
};

export default module;
