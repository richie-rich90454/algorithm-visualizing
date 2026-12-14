/**
 * menger-sponge.ts - Menger Sponge
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Menger sponge is the three-dimensional cousin of the Sierpinski carpet.
 * Start with one cube, cut it into a 3x3x3 block of 27 cubes, and delete the
 * seven that sit at the center of each face plus the one at the very center.
 * Twenty cubes survive, each scaled down by a factor of three. Repeating the
 * same cut on every survivor leaves 20^n cubes at level n and drives the
 * remaining volume to zero while the surface area grows without bound.
 *
 * A cube at integer coordinates (x, y, z) survives n levels exactly when, in
 * base three, at most one of its coordinates has a digit equal to 1 at any
 * position. This module builds the set level by level and projects the cubes
 * isometrically so the holes are visible in two dimensions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(20^n) to enumerate the surviving cubes
 *   Space: O(20^n) for the cube set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per surviving cube, placed by an isometric projection.
 *   - Cubes are colored by height so the layered holes read clearly.
 *   - meta carries the level, the cube count, and the sorted cube list.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Level n lives on a 3^n x 3^n x 3^n lattice.
 *   - The count is exactly 20^n.
 *   - A cube survives iff at most one coordinate digit is 1 at every position.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    level: number;
}

const DEFAULT_LEVEL = 2;
const MAX_LEVEL = 2;
const SQRT3_OVER_2 = Math.sqrt(3) / 2;
const SCALE = 26;

type Cube = [number, number, number];

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const raw = Number(task.level);
    const level = Number.isFinite(raw) ? Math.max(1, Math.min(MAX_LEVEL, Math.trunc(raw))) : DEFAULT_LEVEL;
    return { level };
}

function keyOf([x, y, z]: Cube): string {
    return `${x},${y},${z}`;
}

function project([x, y, z]: Cube): [number, number] {
    return [(x - y) * SQRT3_OVER_2 * SCALE, ((x + y) / 2 - z) * SCALE];
}

function stateFor(z: number): EntityState {
    return z % 2 === 0 ? "sorted" : "highlight";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { level } = normalize(input);
    let cubes: Cube[] = [[0, 0, 0]];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = cubes.map((cube) => {
            const [x, y] = project(cube);
            return {
                id: `cube-${keyOf(cube)}`,
                type: "node",
                label: "",
                value: cube,
                state: stateFor(cube[2]),
                x,
                y: -y,
                width: 8,
                height: 8,
                metadata: { x: cube[0], y: cube[1], z: cube[2] },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                level,
                size: 3 ** level,
                cubes: cubes.map(keyOf).sort(),
                cubeCount: cubes.length,
                ...extra,
            },
        };
    };

    yield frame(`Start with a single unit cube; build up to level ${level}.`, 0);

    for (let current = 1; current <= level; current += 1) {
        const before = cubes.length;
        yield frame(
            `Level ${current}: subdivide each of the ${before} cube(s) into a 3x3x3 block of 27.`,
            1,
        );

        const subdivided: Cube[] = [];
        for (const [x, y, z] of cubes) {
            for (let dx = 0; dx < 3; dx += 1) {
                for (let dy = 0; dy < 3; dy += 1) {
                    for (let dz = 0; dz < 3; dz += 1) {
                        subdivided.push([3 * x + dx, 3 * y + dy, 3 * z + dz]);
                    }
                }
            }
        }
        yield frame(
            `Remove the 7 cubes with two or more center digits: 6 face centers plus the body center.`,
            2,
        );

        cubes = subdivided.filter(([x, y, z]) => {
            const digits = [x % 3, y % 3, z % 3];
            return digits.filter((digit) => digit === 1).length <= 1;
        });
        yield frame(
            `Keep the remaining 20 per block: ${before} -> ${cubes.length} cube(s) at level ${current}.`,
            3,
        );
    }

    if (level > 0) {
        yield frame(`The cut repeats at every scale up to level ${level}.`, 4);
    }

    yield frame(
        `Done: ${cubes.length} cube(s) form the level-${level} Menger sponge on a ${3 ** level}^3 lattice.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "menger-sponge",
    name: "Menger Sponge",
    category: "geometry",
    complexity: { time: "O(20^n)", space: "O(20^n)" },
    defaultInput: { level: DEFAULT_LEVEL },
    visualType: "point",
    run,
    pseudocode: [
        "start with a single unit cube",
        "subdivide every cube into a 3×3×3 block of 27 cubes",
        "delete the center cube of each face and the block's center",
        "keep the remaining 20 cubes",
        "repeat the subdivision for the requested level",
        "done: the survivors form the Menger sponge",
    ],
    education: {
        intuition:
            "Each round punches holes through every face of every remaining block and through its middle. The holes are what make the object interesting: the solid shrinks away while the surface keeps folding into new nooks, so the sponge has zero volume in the limit but infinite surface area.",
        invariants: [
            "Level n lives on a 3^n x 3^n x 3^n lattice.",
            "The number of cubes after n rounds is exactly 20^n.",
            "A cube survives iff at most one of its base-three coordinate digits equals 1 at every position.",
        ],
        correctness:
            "One round keeps a sub-cube exactly when at most one of its offsets is the center digit 1, which is precisely the rule that removes the six face centers and the body center. Applying the same rule to each survivor independently is the recursive definition of the sponge, so the constructed set equals the mathematical Menger sponge at every level. The digit test is equivalent because a coordinate at level n is a base-three number and the recursive offsets are its digits.",
        complexityRationale:
            "There are 20 surviving cubes per block, so level n holds 20^n cubes and enumerating them costs time and space proportional to that count. The intermediate subdivision is 27 times the previous level, a constant factor, so the bound stays O(20^n).",
        uses: [
            "Demonstrating fractal dimension (about 2.727) and self-similarity",
            "Benchmark geometry for renderers and spatial data structures",
            "Teaching recursion, base representation, and volumetric limits",
            "Decorative and architectural modeling",
        ],
        references: [
            "K. Menger, Dimensionstheorie, Teubner, 1928",
            "B. Mandelbrot, The Fractal Geometry of Nature, W. H. Freeman, 1982",
            "M. Bader, Space-Filling Curves: An Introduction with Applications in Scientific Computing, Springer, 2013",
        ],
        workedExample:
            "At level 1 the 27 cubes lose the 6 face centers and the middle, leaving 20. At level 2 each of those 20 is cut again, so 400 cubes remain while the enclosing lattice has grown to 9 x 9 x 9 = 729 cells.",
    },
};

export default module;
