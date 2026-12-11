/**
 * line-integral-convolution.ts – Flow-aligned texture smoothing.
 * For each pixel a streamline is traced forward and backward through a vector
 * field, and noise samples along it are averaged with a Gaussian kernel, so
 * the texture smears along the flow. Time O(rows*cols*steps), Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function hash(r: number, c: number): number {
    let h = (r * 374761393 + c * 668265263) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function defaultNoise(): number[][] {
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => hash(r, c)),
    );
}

function defaultField(): number[][][] {
    const center = 3.5;
    return Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => [-(c - center), r - center]),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            field?: number[][][];
            noise?: number[][];
            steps?: number;
            sigma?: number;
        } | null) ?? {};
    const field = task.field ?? defaultField();
    const noise = task.noise ?? defaultNoise();
    const steps = clamp(Math.floor(task.steps ?? 5), 1, 10);
    const sigma = Math.max(task.sigma ?? 2, 0.1);
    const rows = noise.length;
    const cols = noise[0]?.length ?? 0;
    const output = noise.map((row) => row.slice());
    const done = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false),
    );
    let step = 0;

    const sampleField = (r: number, c: number): [number, number] => {
        const rr = clamp(Math.round(r), 0, rows - 1);
        const cc = clamp(Math.round(c), 0, cols - 1);
        const value = field[rr]?.[cc];
        return [value?.[0] ?? 0, value?.[1] ?? 0];
    };

    const trace = (seedR: number, seedC: number, direction: number): Array<[number, number]> => {
        const path: Array<[number, number]> = [];
        let r = seedR;
        let c = seedC;
        for (let s = 1; s <= steps; s += 1) {
            const [vr, vc] = sampleField(r, c);
            const length = Math.hypot(vr, vc);
            if (length < 1e-9) break;
            r += (direction * vr) / length;
            c += (direction * vc) / length;
            if (r < -0.5 || r > rows - 0.5 || c < -0.5 || c > cols - 0.5) break;
            path.push([Math.round(r), Math.round(c)]);
        }
        return path;
    };

    const snapshot = (
        current: [number, number] | null,
        path: Array<[number, number]>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathKeys = new Set(path.map(([r, c]) => `${r}-${c}`));
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const onPath = pathKeys.has(`${r}-${c}`);
                const finished = done[r]?.[c] ?? false;
                const state: EntityState = isCurrent
                    ? "active"
                    : onPath
                      ? "visited"
                      : finished
                        ? "sorted"
                        : "unvisited";
                const value = finished ? (output[r]?.[c] ?? 0) : (noise[r]?.[c] ?? 0);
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
                    metadata: { row: r, col: c, value: Number(value.toFixed(6)), done: finished },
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
            meta: { rows, cols, steps, sigma, ...meta },
        };
    };

    yield snapshot(null, [], `Start from the noise texture and the vector field.`, 0);

    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            yield snapshot([r, c], [], `Filter pixel (${r}, ${c}).`, 1, { row: r, col: c });

            const forward = trace(r, c, 1);
            const backward = trace(r, c, -1);
            const path = [...backward, ...forward];
            yield snapshot(
                [r, c],
                path,
                `Trace the streamline through (${r}, ${c}): ${path.length} samples.`,
                2,
                { row: r, col: c, pathLength: path.length },
            );

            let weightSum = 1;
            let valueSum = noise[r]?.[c] ?? 0;
            for (const [pr, pc] of path) {
                const distance = Math.hypot(pr - r, pc - c);
                const weight = Math.exp(-(distance * distance) / (2 * sigma * sigma));
                weightSum += weight;
                valueSum += weight * (noise[pr]?.[pc] ?? 0);
            }
            yield snapshot([r, c], path, `Accumulate the kernel weights along the streamline.`, 3, {
                row: r,
                col: c,
                weightSum: Number(weightSum.toFixed(4)),
            });

            const filtered = weightSum > 0 ? valueSum / weightSum : (noise[r]?.[c] ?? 0);
            (output[r] as number[])[c] = filtered;
            (done[r] as boolean[])[c] = true;
            yield snapshot([r, c], path, `Write the normalized value ${filtered.toFixed(3)}.`, 4, {
                row: r,
                col: c,
                filtered: Number(filtered.toFixed(6)),
            });
        }
    }

    yield snapshot(null, [], `Line integral convolution complete: texture follows the flow.`, 5, {
        grid: output.map((row) => row.map((value) => value.toFixed(3)).join(",")),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A short streak along a vector field looks like motion. Line integral convolution builds such streaks from white noise: for each pixel it walks along the field in both directions, collects the noise values it meets, and averages them with a kernel that favors nearby samples. Neighboring pixels share most of their streamline, so their averages are similar, and the noise turns into smooth filaments that follow the flow.",
        invariants: [
            "Each output is a convex combination of noise samples, so it stays inside the noise range.",
            "The seed pixel always contributes with weight one.",
            "A zero vector field leaves every output equal to its own noise value.",
        ],
        correctness:
            "The accumulation is a weighted average with positive weights, which guarantees the range bound. Along a streamline the sampled positions change smoothly, so adjacent seeds produce overlapping paths and therefore correlated outputs; that correlation is exactly the streak. A constant noise texture has the same value at every sample, and since the weights are normalized the output equals that constant. With a zero field the path is empty and the seed value passes through unchanged.",
        complexityRationale:
            "Each pixel traces at most 2*steps positions and performs O(1) work per position, so time is O(rows*cols*steps). The output texture and the done flags are each one image, giving O(rows*cols) space.",
        uses: [
            "Visualizing fluid flow and vector fields",
            "Scientific illustrations and texture synthesis",
            "Fingerprint and fiber orientation enhancement",
        ],
        references: [
            "Cabral and Leedom, Imaging Vector Fields Using Line Integral Convolution, SIGGRAPH (1993)",
            "Stalling and Hege, Fast and Resolution Independent Line Integral Convolution, SIGGRAPH (1995)",
        ],
        workedExample:
            "In a rotational field around the center, the streamline through a pixel is an arc of a circle. Five steps in each direction collect about ten noise samples; with sigma = 2 the nearest samples dominate, so the output is a short arc-shaped average. Pixels on the same circle get nearly the same average, which draws a visible ring.",
    },
    id: "line-integral-convolution",
    name: "Line Integral Convolution",
    category: "geometry",
    complexity: { time: "O(rows * cols * steps)", space: "O(rows * cols)" },
    defaultInput: { field: defaultField(), noise: defaultNoise(), steps: 5, sigma: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a deterministic noise texture and a vector field",
        "for every pixel p",
        "trace the streamline forward and backward along the field",
        "accumulate noise samples with a kernel weight along it",
        "write the normalized accumulation at p",
        "done: the texture is smeared along the flow",
    ],
};

export default module;
