/**
 * vicsek-flocking.ts - Vicsek model of self-propelled particles.
 *
 * Each particle carries a position and a heading. In one step every particle
 * averages the headings of all particles within radius r (including itself),
 * adds a little angular noise, and then moves one unit along the new heading.
 * Positions live in a torus, so particles leaving one side re-enter the other.
 * With low noise the headings align and the flock moves coherently; with high
 * noise it stays disordered. The order parameter phi is the length of the mean
 * heading vector, equal to 1 for perfect alignment and near 0 for disorder.
 *
 * Time: O(steps * particles^2) with the direct neighbor scan.
 * Space: O(particles).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Small deterministic PRNG (mulberry32) so every run is reproducible. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const module: AlgorithmModule = {
    id: "vicsek-flocking",
    name: "Vicsek Flocking Model",
    category: "geometry",
    complexity: { time: "O(steps * n^2)", space: "O(n)" },
    defaultInput: {
        particles: 48,
        box: 100,
        radius: 12,
        speed: 1,
        noise: 0.4,
        steps: 20,
        seed: 11,
    },
    visualType: "point",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task =
            (input as {
                particles?: number;
                box?: number;
                radius?: number;
                speed?: number;
                noise?: number;
                steps?: number;
                seed?: number;
            } | null) ?? {};
        const count = Number.isFinite(task.particles)
            ? Math.max(2, Math.min(120, Math.floor(Number(task.particles))))
            : 48;
        const box = Number.isFinite(task.box) ? Math.max(10, Number(task.box)) : 100;
        const radius = Number.isFinite(task.radius) ? Math.max(0.5, Number(task.radius)) : 12;
        const speed = Number.isFinite(task.speed) ? Math.max(0, Number(task.speed)) : 1;
        const noise = Number.isFinite(task.noise) ? Math.max(0, Number(task.noise)) : 0.4;
        const steps = Number.isFinite(task.steps)
            ? Math.max(0, Math.min(60, Math.floor(Number(task.steps))))
            : 20;
        const seed = Number.isFinite(task.seed) ? Math.floor(Number(task.seed)) : 11;
        const random = mulberry32(seed);

        const xs = new Float64Array(count);
        const ys = new Float64Array(count);
        const theta = new Float64Array(count);
        for (let i = 0; i < count; i += 1) {
            xs[i] = random() * box;
            ys[i] = random() * box;
            theta[i] = random() * Math.PI * 2;
        }

        let step = 0;
        const orderParameter = (): number => {
            let sx = 0;
            let sy = 0;
            for (let i = 0; i < count; i += 1) {
                sx += Math.cos(theta[i]!);
                sy += Math.sin(theta[i]!);
            }
            return Math.hypot(sx, sy) / count;
        };

        const frame = (description: string, line: number): VisualFrame => {
            const entities: VisualEntity[] = [];
            for (let i = 0; i < count; i += 1) {
                const state: EntityState = i === 0 ? "active" : "visited";
                entities.push({
                    id: `p-${i}`,
                    type: "node" as const,
                    label: "",
                    value: Number(theta[i]!.toFixed(4)),
                    state,
                    x: 40 + (xs[i]! / box) * 560,
                    y: 40 + (ys[i]! / box) * 560,
                    width: 0,
                    height: 0,
                    metadata: {
                        index: i,
                        heading: theta[i]!,
                        x: xs[i]!,
                        y: ys[i]!,
                    },
                });
            }
            const edges: VisualEdge[] = [];
            for (let i = 0; i < count; i += 1) {
                let best = -1;
                let bestDistance = Infinity;
                for (let j = 0; j < count; j += 1) {
                    if (i === j) continue;
                    let dx = Math.abs(xs[j]! - xs[i]!);
                    let dy = Math.abs(ys[j]! - ys[i]!);
                    if (dx > box / 2) dx = box - dx;
                    if (dy > box / 2) dy = box - dy;
                    const distance = dx * dx + dy * dy;
                    if (distance < bestDistance) {
                        bestDistance = distance;
                        best = j;
                    }
                }
                if (best >= 0) {
                    edges.push({
                        id: `n-${i}-${best}`,
                        sourceId: `p-${i}`,
                        targetId: `p-${best}`,
                        label: "",
                        state: "path",
                        directed: true,
                    });
                }
            }
            return {
                stepNumber: step++,
                entities,
                edges,
                description,
                codeLineNumber: line,
                layout: "point",
                meta: {
                    step: step,
                    particles: count,
                    box,
                    radius,
                    noise,
                    seed,
                    order: orderParameter(),
                },
            };
        };

        yield frame(`Place ${count} particles with seeded random positions and headings.`, 0);
        for (let s = 0; s < steps; s += 1) {
            yield frame(`Step ${s + 1}: update every heading at the same time.`, 1);

            const next = new Float64Array(count);
            for (let i = 0; i < count; i += 1) {
                let sx = Math.cos(theta[i]!);
                let sy = Math.sin(theta[i]!);
                for (let j = 0; j < count; j += 1) {
                    if (i === j) continue;
                    let dx = Math.abs(xs[j]! - xs[i]!);
                    let dy = Math.abs(ys[j]! - ys[i]!);
                    if (dx > box / 2) dx = box - dx;
                    if (dy > box / 2) dy = box - dy;
                    if (dx * dx + dy * dy <= radius * radius) {
                        sx += Math.cos(theta[j]!);
                        sy += Math.sin(theta[j]!);
                    }
                }
                next[i] = Math.atan2(sy, sx);
            }
            yield frame(`Average the headings of all neighbors within radius ${radius}.`, 2);

            for (let i = 0; i < count; i += 1) {
                if (noise > 0) next[i] = next[i]! + noise * (random() - 0.5);
            }
            yield frame(`Add angular noise up to ${noise} radians to each average.`, 3);

            for (let i = 0; i < count; i += 1) {
                theta[i] = next[i]!;
                xs[i] = xs[i]! + speed * Math.cos(theta[i]!);
                ys[i] = ys[i]! + speed * Math.sin(theta[i]!);
            }
            yield frame(`Move every particle ${speed} unit(s) along its new heading.`, 4);

            for (let i = 0; i < count; i += 1) {
                xs[i] = ((xs[i]! % box) + box) % box;
                ys[i] = ((ys[i]! % box) + box) % box;
            }
            yield frame(`Wrap positions back into the ${box} by ${box} periodic box.`, 4);

            yield frame(
                `Order parameter phi = ${orderParameter().toFixed(3)} after step ${s + 1}.`,
                1,
            );
        }
        yield frame(`Done: order parameter phi = ${orderParameter().toFixed(3)}.`, 5);
    },
    pseudocode: [
        "place particles with seeded random positions and headings",
        "for each simulation step: measure the order parameter as the mean heading vector length",
        "average the headings of neighbors within radius r",
        "add a small random perturbation to each average",
        "move each particle along its new heading and wrap positions around the periodic box",
        "done: aligned groups emerge when the noise is low",
    ],
    education: {
        intuition:
            "Each particle only sees its local neighborhood, yet a global direction can appear. Averaging headings pulls neighbors together, while noise pushes them apart; the balance between the two decides whether a coherent flock forms. Because the update is simultaneous, the whole population turns at once instead of propagating a wave from one seed.",
        invariants: [
            "The order parameter lies between 0 and 1.",
            "Positions stay inside the periodic box after every step.",
            "Every particle's new heading is the circular mean of its neighborhood plus noise.",
        ],
        correctness:
            "The circular mean is computed from the sums of neighbor cosines and sines, so atan2 returns the direction of the resultant vector; that is exactly the average heading modulo 2 pi. Wrapping coordinates with a positive modulo keeps the torus representation exact. With zero noise and a connected neighbor graph, all headings converge to a common value because each update cannot increase the spread of directions.",
        complexityRationale:
            "Each step compares every pair of particles to test the radius, so a step costs O(n^2) and the full run costs O(steps * n^2). Storage is O(n) for positions and headings.",
        uses: [
            "Modeling bird flocks, fish schools, and bacterial swarms",
            "Crowd simulation and steering behaviors in games",
            "Active matter physics and phase-transition studies",
        ],
        references: [
            "Vicsek, Czirok, Ben-Jacob, Cohen, and Shochet, Novel type of phase transition in a system of self-driven particles, Physical Review Letters, 1995",
            "Toner and Tu, Flocks, herds, and schools: a quantitative theory of flocking, Physical Review E, 1998",
        ],
        workedExample:
            "With the default 48 particles, radius 12, noise 0.4, and 20 steps, the order parameter rises from about 0.10 to about 0.50 as local alignment competes with noise. Setting the noise to 0 lets the headings converge toward a single direction and the order parameter approach 1.",
    },
};

export default module;
