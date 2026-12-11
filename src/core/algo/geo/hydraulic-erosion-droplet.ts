/**
 * hydraulic-erosion-droplet.ts – Particle-based terrain erosion.
 * Droplets slide downhill along the height gradient, eroding where the slope
 * is steep and depositing where it flattens or the water slows. Time
 * O(droplets*lifetime), Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function defaultHeight(): number[][] {
    return Array.from({ length: 10 }, (_, r) =>
        Array.from({ length: 10 }, (_, c) => {
            const hill = 0.35 * Math.exp(-(((r - 4) ** 2 + (c - 5) ** 2) / 10));
            return 0.45 + hill + 0.04 * Math.sin(r * 1.3 + c * 0.7);
        }),
    );
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function heightAt(height: number[][], r: number, c: number): number {
    const rows = height.length;
    const cols = height[0]?.length ?? 0;
    const rr = clamp(r, 0, rows - 1);
    const cc = clamp(c, 0, cols - 1);
    const r0 = Math.floor(rr);
    const c0 = Math.floor(cc);
    const r1 = Math.min(rows - 1, r0 + 1);
    const c1 = Math.min(cols - 1, c0 + 1);
    const fr = rr - r0;
    const fc = cc - c0;
    const h00 = height[r0]?.[c0] ?? 0;
    const h10 = height[r1]?.[c0] ?? 0;
    const h01 = height[r0]?.[c1] ?? 0;
    const h11 = height[r1]?.[c1] ?? 0;
    return h00 * (1 - fr) * (1 - fc) + h10 * fr * (1 - fc) + h01 * (1 - fr) * fc + h11 * fr * fc;
}

function gradientAt(height: number[][], r: number, c: number): [number, number] {
    const gr = (heightAt(height, r + 1, c) - heightAt(height, r - 1, c)) / 2;
    const gc = (heightAt(height, r, c + 1) - heightAt(height, r, c - 1)) / 2;
    return [gr, gc];
}

function addAt(height: number[][], r: number, c: number, amount: number): void {
    const rows = height.length;
    const cols = height[0]?.length ?? 0;
    const rr = clamp(r, 0, rows - 1);
    const cc = clamp(c, 0, cols - 1);
    const r0 = Math.floor(rr);
    const c0 = Math.floor(cc);
    const r1 = Math.min(rows - 1, r0 + 1);
    const c1 = Math.min(cols - 1, c0 + 1);
    const fr = rr - r0;
    const fc = cc - c0;
    (height[r0] as number[])[c0] += amount * (1 - fr) * (1 - fc);
    (height[r1] as number[])[c0] += amount * fr * (1 - fc);
    (height[r0] as number[])[c1] += amount * (1 - fr) * fc;
    (height[r1] as number[])[c1] += amount * fr * fc;
}

interface DropletResult {
    start: [number, number];
    path: Array<[number, number]>;
    eroded: number;
    deposited: number;
    sediment: number;
    water: number;
}

function simulateDroplet(
    height: number[][],
    startR: number,
    startC: number,
    lifetime: number,
): DropletResult {
    const rows = height.length;
    const cols = height[0]?.length ?? 0;
    const inertia = 0.05;
    const capacityFactor = 3;
    const minCapacity = 0.005;
    const erodeFactor = 0.3;
    const evaporate = 0.01;
    const gravity = 4;

    let r = startR;
    let c = startC;
    let dr = 0;
    let dc = 0;
    let speed = 1;
    let water = 1;
    let sediment = 0;
    let eroded = 0;
    let deposited = 0;
    const path: Array<[number, number]> = [];

    for (let life = 0; life < lifetime; life += 1) {
        const [gr, gc] = gradientAt(height, r, c);
        dr = dr * inertia - gr * (1 - inertia);
        dc = dc * inertia - gc * (1 - inertia);
        const length = Math.hypot(dr, dc);
        if (length < 1e-12) break;
        dr /= length;
        dc /= length;

        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr > rows - 1 || nc < 0 || nc > cols - 1) break;

        const oldHeight = heightAt(height, r, c);
        const newHeight = heightAt(height, nr, nc);
        const delta = newHeight - oldHeight;
        const capacity = Math.max(-delta * speed * water * capacityFactor, minCapacity);

        if (sediment > capacity || delta > 0) {
            const amount =
                delta > 0 ? Math.min(delta, sediment) : Math.min(sediment - capacity, -delta);
            if (amount > 0) {
                addAt(height, r, c, amount);
                sediment -= amount;
                deposited += amount;
            }
        } else {
            const amount = Math.min((capacity - sediment) * erodeFactor, -delta);
            const removed = Math.min(amount, Math.max(0, heightAt(height, r, c)));
            if (removed > 0) {
                addAt(height, r, c, -removed);
                sediment += removed;
                eroded += removed;
            }
        }

        speed = Math.sqrt(Math.max(0, speed * speed - delta * gravity));
        water *= 1 - evaporate;
        r = nr;
        c = nc;
        path.push([Math.round(r), Math.round(c)]);
    }

    if (sediment > 0) {
        addAt(height, r, c, sediment);
        deposited += sediment;
        sediment = 0;
    }
    return { start: [startR, startC], path, eroded, deposited, sediment, water };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            height?: number[][];
            droplets?: number;
            lifetime?: number;
            seed?: number;
        } | null) ?? {};
    const initial = task.height ?? defaultHeight();
    const droplets = clamp(Math.floor(task.droplets ?? 16), 1, 40);
    const lifetime = clamp(Math.floor(task.lifetime ?? 20), 4, 60);
    const seed = task.seed ?? 7;
    const height = initial.map((row) => row.slice());
    const rows = height.length;
    const cols = height[0]?.length ?? 0;
    const rng = makeRng(seed);
    let step = 0;

    const snapshot = (
        result: DropletResult | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const pathKeys = new Set((result?.path ?? []).map(([r, c]) => `${r}-${c}`));
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const isStart = result !== null && result.start[0] === r && result.start[1] === c;
                const onPath = pathKeys.has(`${r}-${c}`);
                const state: EntityState = final
                    ? "sorted"
                    : isStart
                      ? "active"
                      : onPath
                        ? "visited"
                        : "unvisited";
                const value = height[r]?.[c] ?? 0;
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: value.toFixed(2),
                    value: Number(value.toFixed(6)),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c, height: Number(value.toFixed(6)) },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { rows, cols, droplets, lifetime, seed, ...meta },
        };
    };

    yield snapshot(null, `Start from the seeded ${rows}x${cols} heightmap.`, 0);

    for (let d = 0; d < droplets; d += 1) {
        const startR = rng() * (rows - 1);
        const startC = rng() * (cols - 1);
        const result = simulateDroplet(height, startR, startC, lifetime);
        yield snapshot(
            result,
            `Droplet ${d + 1} starts at (${startR.toFixed(2)}, ${startC.toFixed(2)}).`,
            1,
            { droplet: d },
        );
        yield snapshot(result, `Follow droplet ${d + 1} for up to ${lifetime} steps.`, 2, {
            droplet: d,
        });
        yield snapshot(result, `It traced a ${result.path.length}-cell downhill path.`, 3, {
            droplet: d,
            pathLength: result.path.length,
        });
        yield snapshot(
            result,
            `Eroded ${result.eroded.toFixed(4)} and deposited ${result.deposited.toFixed(4)}.`,
            4,
            {
                droplet: d,
                eroded: Number(result.eroded.toFixed(6)),
                deposited: Number(result.deposited.toFixed(6)),
            },
        );
        yield snapshot(result, `Water left ${result.water.toFixed(4)}; sediment cleared.`, 5, {
            droplet: d,
            water: Number(result.water.toFixed(6)),
        });
    }

    yield snapshot(
        null,
        `Erosion complete: the terrain is carved into valleys.`,
        6,
        { totalHeight: height.flat().reduce((a, b) => a + b, 0) },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Rain flowing downhill carries soil with it. Each droplet follows the steepest descent, picking up sediment where the slope is steep and dropping it where the terrain flattens or the water slows. Many droplets together carve channels and build the fans where they deposit their load.",
        invariants: [
            "The total terrain height plus the sediment in transit is conserved, because every removal is added to the droplet and every deposit is removed from it.",
            "Heights never go below zero, since a droplet can only remove what is locally present.",
            "On flat terrain the gradient is zero, the droplet stops immediately, and nothing changes.",
        ],
        correctness:
            "Each height change is paired with an opposite change in the droplet's sediment, and the bilinear weights used to distribute a change sum to one, so the sum of all heights is invariant. A droplet can only erode an amount bounded by the local drop in height and by the height actually present, which keeps the terrain non-negative. On a flat map the gradient vanishes, so the direction is undefined, the loop exits, and the heightmap is returned unchanged.",
        complexityRationale:
            "Each droplet performs at most lifetime steps and each step does constant work with four bilinear writes, so the time is O(droplets*lifetime) plus the cost of building the frames. The heightmap is the only state, at O(rows*cols) space.",
        uses: [
            "Procedural terrain generation for games and film",
            "Geomorphology simulations of gullies and alluvial fans",
            "Generating realistic height fields for rendering",
        ],
        references: [
            "Musgrave, Kolb and Mace, The Synthesis and Rendering of Eroded Fractal Terrains, SIGGRAPH (1989)",
            "Mei, Decaudin and Hu, Fast Hydraulic Erosion Simulation and Visualization on GPU, Pacific Graphics (2007)",
            "Lague, Coding Adventure: Hydraulic Erosion (2019)",
        ],
        workedExample:
            "On a hill of height 0.8 next to a valley of 0.4, a droplet sees a gradient pointing downhill and steps toward the valley. The height drop is -0.4, so the capacity is large, and it erodes a small amount at the current cell while accelerating. When it reaches flat ground the drop is near zero, capacity collapses, and the carried sediment is deposited, forming a small fan.",
    },
    id: "hydraulic-erosion-droplet",
    name: "Hydraulic Erosion (Droplet)",
    category: "geometry",
    complexity: { time: "O(droplets * lifetime)", space: "O(rows * cols)" },
    defaultInput: { height: defaultHeight(), droplets: 16, lifetime: 20, seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a seeded heightmap and a droplet source",
        "for each droplet",
        "repeat for its lifetime",
        "follow the height gradient downhill",
        "erode where the slope steepens and deposit where it flattens",
        "carry sediment and evaporate the water",
        "done: the terrain is carved into valleys",
    ],
};

export default module;
