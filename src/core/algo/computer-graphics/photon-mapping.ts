/**
 * photon-mapping.ts - Forward Photon Tracing and Kernel Density Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Photon mapping renders a scene by shooting light particles from the source
 * rather than rays from the eye. Each photon carries a share of the light
 * power, travels in a random direction, and is deposited wherever it strikes a
 * diffuse surface. The scattered cloud of deposits is the photon map. Any
 * point's brightness is then estimated by counting the power of photons inside
 * a small disk around it:
 *
 *   theta_i ~ Uniform(0, 2 pi)          direction of photon i
 *   x_i      = floor position of the traced ray, if it hits the floor
 *   E(q)     = sum over |x_i - q| <= r of (P / N) / (2 r)
 *
 * This is a Monte Carlo estimate: the photon density converges to the emitted
 * radiance distribution, so the disk average converges to the irradiance as N
 * grows and r shrinks with N r large. An occluder blocks photons, which casts
 * a shadow that the map reproduces without any explicit shadow test at query
 * time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N + Q * N) for N photons and Q queries with brute-force search
 *   Space: O(N + B) for the stored photons and the B floor bins
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per floor bin, height = power deposited in that bin.
 *   - The bin just updated is YELLOW (comparing); earlier bins are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Occluder {
    x1: number;
    x2: number;
    y: number;
}

interface Task {
    light?: [number, number];
    photons?: number;
    radius?: number;
    bins?: number;
    seed?: number;
    occluder?: Occluder | null;
}

const DEFAULT_LIGHT: [number, number] = [0.5, 1];
const DEFAULT_OCCLUDER: Occluder = { x1: 0.2, x2: 0.4, y: 0.5 };

function normalize(input: unknown): { light: [number, number]; photons: number; radius: number; bins: number; seed: number; occluder: Occluder | null } {
    const task = (input as Task | null) ?? {};
    const rawLight = Array.isArray(task.light) ? task.light : DEFAULT_LIGHT;
    const light: [number, number] = [
        Math.max(0.01, Math.min(0.99, Number(rawLight[0] ?? DEFAULT_LIGHT[0]))),
        Math.max(0.1, Math.min(2, Number(rawLight[1] ?? DEFAULT_LIGHT[1]))),
    ];
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        Number.isFinite(value) ? Math.max(low, Math.min(high, Number(value))) : fallback;
    let occluder: Occluder | null = DEFAULT_OCCLUDER;
    if (task.occluder === null) occluder = null;
    else if (task.occluder && typeof task.occluder === "object") {
        const raw = task.occluder;
        occluder = {
            x1: number(raw.x1, DEFAULT_OCCLUDER.x1, 0, 1),
            x2: number(raw.x2, DEFAULT_OCCLUDER.x2, 0, 1),
            y: number(raw.y, DEFAULT_OCCLUDER.y, 0.01, 2),
        };
    }
    return {
        light,
        photons: Math.floor(number(task.photons, 256, 16, 2048)),
        radius: number(task.radius, 0.12, 0.01, 0.5),
        bins: Math.floor(number(task.bins, 20, 4, 40)),
        seed: Math.floor(number(task.seed, 11, 0, 2 ** 31 - 1)),
        occluder,
    };
}

interface Hit {
    kind: "floor" | "occluder" | "escaped";
    x: number;
}

/** Cast a ray from the light in direction (dx, dy) against the floor and occluder. */
export function trace(light: [number, number], occluder: Occluder | null, dx: number, dy: number): Hit {
    let best = Number.POSITIVE_INFINITY;
    let hit: Hit = { kind: "escaped", x: 0 };
    if (dy < -1e-12) {
        const t = -light[1] / dy;
        const x = light[0] + t * dx;
        if (t > 0 && x >= 0 && x <= 1) {
            best = t;
            hit = { kind: "floor", x };
        }
    }
    if (occluder && Math.abs(dy) > 1e-12) {
        const t = (occluder.y - light[1]) / dy;
        const x = light[0] + t * dx;
        if (t > 0 && t < best && x >= occluder.x1 && x <= occluder.x2) {
            hit = { kind: "occluder", x };
        }
    }
    return hit;
}

const round = (value: number): number => Number(value.toFixed(9));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { light, photons, radius, bins, seed, occluder } = normalize(input);

    let rng = seed >>> 0;
    const nextUniform = (): number => {
        rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
        return (rng + 0.5) / 4294967296;
    };

    const angles: number[] = [];
    const hits: number[] = [];
    const stored: number[] = [];
    const binPower = new Array<number>(bins).fill(0);
    const power = 1 / photons;
    let blocked = 0;
    let escaped = 0;
    let activeBin = -1;
    let step = 0;

    const queries: number[] = Array.from({ length: 9 }, (_, index) => 0.1 + (0.8 * index) / 8);
    const estimates = new Array<number>(queries.length).fill(0);

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = binPower.map((value, index) => {
            const entityState: EntityState =
                index === activeBin ? "comparing" : value > 0 ? "sorted" : "idle";
            return {
                id: `bin-${index}`,
                type: "bar",
                label: value.toFixed(3),
                value,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                light,
                occluder: occluder ? `${occluder.x1}-${occluder.x2}@${occluder.y}` : "none",
                radius,
                photons,
                power: round(power),
                bins: binPower.map(round),
                storedCount: stored.length,
                blocked,
                escaped,
                ...extra,
            },
        };
    };

    yield frame(
        `Shoot ${photons} photons from (${light[0]}, ${light[1]}) at a floor of ${bins} bins, kernel radius ${radius}.`,
        0,
    );

    for (let i = 0; i < photons; i += 1) {
        yield frame(`Photon ${i + 1} of ${photons}: start tracing.`, 1);

        const angle = 2 * Math.PI * nextUniform();
        angles.push(angle);
        yield frame(`Draw angle theta = ${angle.toFixed(4)} radians from the seeded stream.`, 2, {
            photon: i,
        });

        const hit = trace(light, occluder, Math.cos(angle), Math.sin(angle));
        hits.push(hit.kind === "floor" ? hit.x : -1);
        yield frame(
            hit.kind === "floor"
                ? `The ray reaches the floor at x = ${hit.x.toFixed(4)}.`
                : hit.kind === "occluder"
                  ? `The ray is blocked by the occluder at x = ${hit.x.toFixed(4)}.`
                  : "The ray leaves the scene without hitting anything.",
            3,
            { photon: i, hit: hit.kind },
        );

        if (hit.kind === "floor") {
            stored.push(hit.x);
            activeBin = Math.max(0, Math.min(bins - 1, Math.floor(hit.x * bins)));
            binPower[activeBin] = (binPower[activeBin] ?? 0) + power;
            yield frame(`Deposit power ${power.toFixed(6)} in bin ${activeBin}.`, 4, {
                photon: i,
                bin: activeBin,
            });
        } else {
            if (hit.kind === "occluder") blocked += 1;
            else escaped += 1;
            yield frame(`No deposit: the photon is ${hit.kind}.`, 4, { photon: i, hit: hit.kind });
        }
    }
    activeBin = -1;

    yield frame(`The photon map holds ${stored.length} deposits; now estimate the irradiance.`, 5, {
        stored: stored.map(round),
        hits: hits.slice(),
        angles: angles.map(round),
    });

    for (let q = 0; q < queries.length; q += 1) {
        const query = queries[q] as number;
        yield frame(`Query q = ${query.toFixed(3)}: gather photons within ${radius}.`, 6, { query });
        let total = 0;
        for (const x of stored) {
            if (Math.abs(x - query) <= radius) total += power;
        }
        estimates[q] = total / (2 * radius);
        yield frame(
            `E(${query.toFixed(3)}) = ${total.toFixed(4)} / ${(2 * radius).toFixed(2)} = ${estimates[q]?.toFixed(6)}.`,
            7,
            { query, estimate: round(estimates[q] as number) },
        );
    }

    yield frame(
        `Done: ${stored.length} stored, ${blocked} blocked, ${escaped} escaped; ${estimates.length} irradiance estimates.`,
        8,
        {
            stored: stored.map(round),
            hits: hits.slice(),
            angles: angles.map(round),
            queries,
            estimates: estimates.map(round),
        },
    );
}

const module: AlgorithmModule = {
    id: "photon-mapping",
    name: "Photon Mapping (Forward Tracing)",
    category: "computer-graphics",
    complexity: { time: "O(N + Q*N)", space: "O(N + B)" },
    defaultInput: {
        light: DEFAULT_LIGHT,
        photons: 256,
        radius: 0.12,
        bins: 20,
        seed: 11,
        occluder: DEFAULT_OCCLUDER,
    },
    visualType: "array",
    run,
    pseudocode: [
        "input: light, floor, occluder, photon count N, kernel radius r, seed",
        "for each photon i = 1..N",
        "   draw an angle theta from the seeded uniform stream",
        "   trace the ray from the light to the nearest surface",
        "   if it hits the diffuse floor, store (x, power = P/N)",
        "for each query point q on the floor",
        "   sum the power of stored photons with |x - q| <= r",
        "   estimate E(q) = sum / (2 r)",
        "done: report the photon map and irradiance estimates",
    ],
    education: {
        intuition:
            "Tracing rays from the eye asks what a pixel sees, but it is a poor way to reuse work because every pixel starts a fresh search. Photon mapping turns the problem around: the light scatters a fixed budget of energy over the scene once, and every query then reads the same map. Bright regions simply collect more photons, and an obstacle carves a shadow by removing deposits rather than by testing every query against the geometry.",
        invariants: [
            "Every stored photon carries exactly P/N power.",
            "Stored plus blocked plus escaped photons equals N.",
            "A stored photon lies on the floor segment and its ray never crosses the occluder.",
            "The disk estimate at a query is the exact power sum over photons within r, divided by 2r.",
        ],
        correctness:
            "A uniformly random direction makes the photon land on the floor with the Cauchy density (1/2) * h / (pi (h^2 + u^2)), where h is the light height and u the horizontal offset. The kernel estimate of that density times P converges to the irradiance by the law of large numbers, and the box kernel average is unbiased for the smoothed irradiance. Ray casting against the two segments returns the nearest intersection, so a photon is stored exactly when an unobstructed straight line from the light reaches the floor. Queries are ordinary sums over the stored cloud, so their values follow the definition exactly.",
        complexityRationale:
            "Tracing N photons is O(N) constant-time work each, and answering Q queries by scanning the whole map is O(Q N). Storing the deposits is O(N) and the floor bins take O(B) space.",
        uses: [
            "Global illumination in offline renderers",
            "Caustics and indirect lighting previews",
            "Teaching Monte Carlo integration and density estimation",
        ],
        references: [
            "H. W. Jensen, Global Illumination using Photon Maps, Eurographics Workshop on Rendering, 1996",
            "H. W. Jensen, Realistic Image Synthesis Using Photon Mapping, A K Peters, 2001",
            "P. Shirley, Realistic Ray Tracing, A K Peters",
        ],
        workedExample:
            "With the light at (0.5, 1) and no occluder, the photons pile up under the light and thin out toward the edges, following a bell-shaped Cauchy profile. Adding the occluder from 0.2 to 0.4 at height 0.5 removes every photon whose straight path crosses that segment, so the bins under it fall toward zero while the bins outside keep their density. A query in the shadow then sums only the few photons that leaked around the edge through the kernel radius.",
    },
};

export default module;
