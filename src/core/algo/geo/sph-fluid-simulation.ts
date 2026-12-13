/**
 * sph-fluid-simulation.ts - 2D smoothed particle hydrodynamics
 *
 * Particles carry mass, velocity, and position. Density is a weighted sum of
 * the Poly6 kernel over neighbors, pressure follows a stiff equation of state,
 * and forces come from the Spiky pressure gradient plus a viscosity Laplacian.
 * Semi-implicit Euler advances the system. The neighbor loop is the O(n^2)
 * teaching version; production codes use a uniform grid or a k-d tree.
 *
 * Time O(steps * n^2), Space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vec = [number, number];

type Input = {
    particles?: number;
    steps?: number;
    h?: number;
    restDensity?: number;
    stiffness?: number;
    viscosity?: number;
    gravity?: number;
};

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
}

function poly6(r: number, h: number): number {
    if (r >= h) return 0;
    const q = h * h - r * r;
    return (4 / (Math.PI * h ** 8)) * q * q * q;
}

function spikyGradient(r: number, h: number): number {
    if (r >= h || r <= 1e-9) return 0;
    return (-30 / (Math.PI * h ** 5)) * (h - r) ** 2;
}

function viscosityLaplacian(r: number, h: number): number {
    if (r >= h) return 0;
    return (40 / (Math.PI * h ** 5)) * (h - r);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const count = Math.max(1, Math.min(120, Math.floor(task.particles ?? 25)));
    const steps = Math.max(1, Math.min(80, Math.floor(task.steps ?? 30)));
    const h = typeof task.h === "number" && task.h > 0 ? task.h : 1;
    const restDensity = typeof task.restDensity === "number" ? task.restDensity : 4;
    const stiffness = typeof task.stiffness === "number" ? task.stiffness : 0.2;
    const viscosity = typeof task.viscosity === "number" ? task.viscosity : 0.05;
    const gravity = typeof task.gravity === "number" ? task.gravity : -2;
    const dt = 0.01;
    const minX = 0.5;
    const maxX = 7.5;
    const minY = 0.5;
    const maxY = 5.5;

    const particles: Particle[] = [];
    const side = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i += 1) {
        const gx = i % side;
        const gy = Math.floor(i / side);
        particles.push({ x: 1 + gx * 0.5, y: 2 + gy * 0.5, vx: 0, vy: 0 });
    }

    const densities: number[] = new Array<number>(count).fill(0);
    const pressures: number[] = new Array<number>(count).fill(0);

    let step = 0;

    const frame = (
        line: number,
        description: string,
        simStep: number,
        extra: Record<string, number[] | number | string> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = particles.map((p, i) => {
            const rho = densities[i] ?? 0;
            const state: EntityState =
                rho > restDensity * 1.05 ? "comparing" : rho > restDensity * 0.6 ? "active" : "visited";
            return {
                id: `p-${i}`,
                type: "node" as const,
                label: String(i),
                value: rho,
                state,
                x: p.x * 50,
                y: -p.y * 50,
                width: 0,
                height: 0,
                metadata: { index: i, x: p.x, y: p.y },
            };
        });
        const kineticEnergy = particles.reduce(
            (sum, p) => sum + 0.5 * (p.vx * p.vx + p.vy * p.vy),
            0,
        );
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                simStep,
                h,
                restDensity,
                densities: densities.map((d) => d),
                positions: particles.flatMap((p) => [p.x, p.y]),
                densityMin: Math.min(...densities),
                densityMax: Math.max(...densities),
                kineticEnergy,
                ...extra,
            },
        };
    };

    yield frame(0, `Set up ${count} particles with smoothing radius h = ${h}.`, 0);

    const computeDensity = (): void => {
        for (let i = 0; i < count; i += 1) densities[i] = poly6(0, h);
        for (let i = 0; i < count; i += 1) {
            for (let j = i + 1; j < count; j += 1) {
                const a = particles[i] as Particle;
                const b = particles[j] as Particle;
                const r = Math.hypot(a.x - b.x, a.y - b.y);
                const w = poly6(r, h);
                densities[i] = (densities[i] ?? 0) + w;
                densities[j] = (densities[j] ?? 0) + w;
            }
        }
    };

    for (let t = 0; t < steps; t += 1) {
        computeDensity();

        if (t === 0) {
            const pairs: string[] = [];
            for (let i = 0; i < count && pairs.length < 8; i += 1) {
                for (let j = i + 1; j < count && pairs.length < 8; j += 1) {
                    const a = particles[i] as Particle;
                    const b = particles[j] as Particle;
                    if (Math.hypot(a.x - b.x, a.y - b.y) < h) pairs.push(`${i}-${j}`);
                }
            }
            yield frame(1, `Neighbor pairs within h: ${pairs.join(", ") || "none"}.`, t);
        }

        yield frame(
            2,
            `Step ${t}: density ranges ${Math.min(...densities).toFixed(2)} to ${Math.max(...densities).toFixed(2)}.`,
            t,
        );

        for (let i = 0; i < count; i += 1) {
            pressures[i] = Math.max(0, stiffness * ((densities[i] ?? 0) - restDensity));
        }

        if (t === 0) {
            yield frame(3, `Pressure p_i = max(0, k (rho_i - rho0)) for every particle.`, t);
        }

        const fx: number[] = new Array<number>(count).fill(0);
        const fy: number[] = new Array<number>(count).fill(0);
        for (let i = 0; i < count; i += 1) {
            fy[i] = (fy[i] ?? 0) + gravity;
        }

        for (let i = 0; i < count; i += 1) {
            for (let j = i + 1; j < count; j += 1) {
                const a = particles[i] as Particle;
                const b = particles[j] as Particle;
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const r = Math.hypot(dx, dy);
                if (r >= h || r <= 1e-9) continue;
                const grad = spikyGradient(r, h);
                const gx = (grad * dx) / r;
                const gy = (grad * dy) / r;
                const pi = pressures[i] ?? 0;
                const pj = pressures[j] ?? 0;
                const rhoi = Math.max(1e-6, densities[i] ?? 0);
                const rhoj = Math.max(1e-6, densities[j] ?? 0);
                const pressureTerm = (pi + pj) / 2;
                fx[i] = (fx[i] ?? 0) - (pressureTerm / rhoj) * gx;
                fy[i] = (fy[i] ?? 0) - (pressureTerm / rhoj) * gy;
                fx[j] = (fx[j] ?? 0) + (pressureTerm / rhoi) * gx;
                fy[j] = (fy[j] ?? 0) + (pressureTerm / rhoi) * gy;

                const lap = viscosityLaplacian(r, h);
                fx[i] = (fx[i] ?? 0) + (viscosity * (b.vx - a.vx) * lap) / rhoj;
                fy[i] = (fy[i] ?? 0) + (viscosity * (b.vy - a.vy) * lap) / rhoj;
                fx[j] = (fx[j] ?? 0) + (viscosity * (a.vx - b.vx) * lap) / rhoi;
                fy[j] = (fy[j] ?? 0) + (viscosity * (a.vy - b.vy) * lap) / rhoi;
            }
        }

        yield frame(
            4,
            `Step ${t}: pairwise pressure and viscosity forces summed; gravity added.`,
            t,
            { forceMax: Math.max(...fx.map((v, i) => Math.hypot(v, fy[i] ?? 0))) },
        );

        for (let i = 0; i < count; i += 1) {
            const p = particles[i] as Particle;
            p.vx += dt * (fx[i] ?? 0);
            p.vy += dt * (fy[i] ?? 0);
            const speed = Math.hypot(p.vx, p.vy);
            if (speed > 2) {
                p.vx /= speed / 2;
                p.vy /= speed / 2;
            }
            p.x += dt * p.vx;
            p.y += dt * p.vy;
            if (p.x < minX) {
                p.x = minX;
                p.vx = Math.abs(p.vx) * 0.4;
            }
            if (p.x > maxX) {
                p.x = maxX;
                p.vx = -Math.abs(p.vx) * 0.4;
            }
            if (p.y < minY) {
                p.y = minY;
                p.vy = Math.abs(p.vy) * 0.4;
            }
            if (p.y > maxY) {
                p.y = maxY;
                p.vy = -Math.abs(p.vy) * 0.4;
            }
        }

        yield frame(5, `Step ${t}: semi-implicit Euler update with wall collisions.`, t, {
            meanSpeed:
                particles.reduce((sum, p) => sum + Math.hypot(p.vx, p.vy), 0) / Math.max(1, count),
        });
    }

    yield frame(
        6,
        `Done after ${steps} steps: ${count} particles, kinetic energy ${particles
            .reduce((sum, p) => sum + 0.5 * (p.vx * p.vx + p.vy * p.vy), 0)
            .toFixed(4)}.`,
        steps - 1,
    );
}

const module: AlgorithmModule = {
    id: "sph-fluid-simulation",
    name: "Smoothed Particle Hydrodynamics",
    category: "geometry",
    complexity: { time: "O(steps·n²)", space: "O(n)" },
    defaultInput: { particles: 25, steps: 30, h: 1, restDensity: 4, stiffness: 0.2, viscosity: 0.05, gravity: -2 },
    visualType: "point",
    run,
    pseudocode: [
        "set up particles with mass m, smoothing radius h, rest density rho0, and initial positions",
        "for each particle, sum m * W(r,h) over every neighbor within h to get density",
        "pressure p_i <- max(0, k * (rho_i - rho0))",
        "pressure force uses the spiky gradient; viscosity uses the Laplacian kernel",
        "add gravity and sum the pairwise forces on both particles of each pair",
        "integrate velocity and position with semi-implicit Euler and enforce the walls",
        "repeat for the requested number of steps and report the final blob",
    ],
    education: {
        intuition:
            "A fluid can be modeled as a cloud of particles that push on each other when they crowd together. Each particle asks its neighbors within a smoothing radius how densely packed it is; high density raises pressure, and pressure pushes particles down the gradient of the kernel toward open space. Viscosity averages nearby velocities so fast particles drag slow ones, and gravity pulls the whole cloud down.",
        invariants: [
            "The particle count is conserved; particles never appear or disappear.",
            "Density is a symmetric sum: both members of a pair receive the same kernel contribution.",
            "Pressure is non-negative, so it pushes particles apart rather than attracting them.",
            "Positions stay inside the wall box because each integration clamps and reflects them.",
        ],
        correctness:
            "Density is a quadrature of the mass distribution with a normalized kernel, so it approximates the continuum density as the particle spacing shrinks. The pressure force is the gradient of the pressure term, and equal-and-opposite pairwise updates conserve total momentum apart from gravity and walls. Semi-implicit Euler is first-order accurate in time; with a small enough step it follows the pressure and viscosity fields stably.",
        complexityRationale:
            "Each step examines every unordered pair once, which is O(n^2) work, and there are `steps` of them, giving O(steps * n^2) time. Only per-particle arrays are stored, so space is O(n); a uniform grid would reduce the time to O(steps * n) for a nearly uniform neighbor count.",
        uses: [
            "Fluid and splash effects in games and film",
            "Astrophysics and cosmology simulations",
            "Impact and fracture modeling in engineering",
            "Teaching particle-based continuum methods",
        ],
        references: [
            "Monaghan, 'Smoothed Particle Hydrodynamics', Annual Review of Astronomy and Astrophysics 1992",
            "Müller, Charypar, and Gross, 'Particle-Based Fluid Simulation for Interactive Applications', SCA 2003",
            "Becker and Teschner, 'Weakly Compressible SPH for Free Surface Flows', SCA 2007",
        ],
        workedExample:
            "With a 5 by 5 block of particles spaced 0.5 apart and h = 1, a particle in the middle sees 12 neighbors. Summing the Poly6 kernel gives a density near 4, so with rho0 = 4 its pressure is close to zero. After gravity pulls the block down, the wall particles are compressed, their density rises above 4, and the resulting pressure pushes them back into the blob.",
    },
};

export default module;
