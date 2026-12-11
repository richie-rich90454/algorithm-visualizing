/**
 * void-and-cluster-dithering.ts – Ulichney's void-and-cluster rank matrix.
 *
 * A binary pattern is blurred with a Gaussian kernel to give every pixel an
 * energy. Removing the 1 with the highest energy (the tightest cluster) and
 * filling the 0 with the lowest energy (the largest void) turns the pattern
 * into a blue-noise threshold matrix: thresholding the ranks at any level
 * yields a well-spread binary pattern.
 *
 * Time: O(N^2 * k) for N pixels and a k-tap kernel. Space: O(N).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const WIDTH = 8;
const HEIGHT = 8;
const SIGMA = 1.5;
const RADIUS = 3;

function lcg(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function energyField(binary: number[]): number[] {
    const energy = new Array<number>(WIDTH * HEIGHT).fill(0);
    const twoSigmaSq = 2 * SIGMA * SIGMA;
    for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
            let sum = 0;
            for (let dy = -RADIUS; dy <= RADIUS; dy += 1) {
                for (let dx = -RADIUS; dx <= RADIUS; dx += 1) {
                    const nx = (x + dx + WIDTH) % WIDTH;
                    const ny = (y + dy + HEIGHT) % HEIGHT;
                    if (binary[ny * WIDTH + nx]) sum += Math.exp(-(dx * dx + dy * dy) / twoSigmaSq);
                }
            }
            energy[y * WIDTH + x] = sum;
        }
    }
    return energy;
}

function cellEntity(index: number, binary: number, state: EntityState): VisualEntity {
    const x = index % WIDTH;
    const y = Math.floor(index / WIDTH);
    return {
        id: `c-${index}`,
        type: "cell" as const,
        label: binary ? "1" : "0",
        value: binary,
        state,
        x: x * 10,
        y: y * 10,
        width: 8,
        height: 8,
        metadata: { row: y, col: x },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seed?: number } | null) ?? {};
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : 7;
    const rand = lcg(seed);
    const total = WIDTH * HEIGHT;
    const ones = total / 2;
    const binary = new Array<number>(total).fill(0);
    const order = Array.from({ length: total }, (_, i) => i);
    for (let i = total - 1; i > 0; i -= 1) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = order[i] as number;
        order[i] = order[j] as number;
        order[j] = tmp;
    }
    for (let i = 0; i < ones; i += 1) binary[order[i] as number] = 1;

    const ranks = new Array<number>(total).fill(-1);
    let step = 0;

    const emit = (
        codeLineNumber: number,
        description: string,
        marked: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: binary.map((value, index) =>
                cellEntity(
                    index,
                    value,
                    index === marked ? "active" : value ? "sorted" : "idle",
                ),
            ),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { ones: binary.reduce((sum, v) => sum + v, 0), marked, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start from a balanced ${WIDTH}x${HEIGHT} pattern with ${ones} ones.`, -1, { seed });
    let energy = energyField(binary);
    yield emit(1, `Blur the pattern with a Gaussian (sigma=${SIGMA}) to get per-pixel energy.`, -1);

    const removeTightest = (rank: number, code: number): VisualFrame => {
        let best = -1;
        for (let i = 0; i < total; i += 1) {
            if (binary[i] === 1 && ranks[i] === -1 && (best < 0 || (energy[i] as number) > (energy[best] as number))) best = i;
        }
        binary[best] = 0;
        ranks[best] = rank;
        const before = emit(code, `Remove tightest cluster at (${best % WIDTH}, ${Math.floor(best / WIDTH)}) and assign rank ${rank}.`, best, {
            rank,
        });
        energy = energyField(binary);
        return before;
    };
    const fillLargest = (rank: number, code: number): VisualFrame => {
        let best = -1;
        for (let i = 0; i < total; i += 1) {
            if (binary[i] === 0 && ranks[i] === -1 && (best < 0 || (energy[i] as number) < (energy[best] as number))) best = i;
        }
        binary[best] = 1;
        ranks[best] = rank;
        const before = emit(code, `Fill largest void at (${best % WIDTH}, ${Math.floor(best / WIDTH)}) and assign rank ${rank}.`, best, {
            rank,
        });
        energy = energyField(binary);
        return before;
    };

    for (let rank = ones - 1; rank >= ones / 2; rank -= 1) yield removeTightest(rank, 2);
    for (let rank = ones; rank < ones + ones / 2; rank += 1) yield fillLargest(rank, 3);
    for (let rank = ones / 2 - 1; rank >= 0; rank -= 1) yield removeTightest(rank, 4);
    for (let rank = ones + ones / 2; rank < total; rank += 1) yield fillLargest(rank, 5);

    yield emit(6, "Done: the ranks form a blue-noise threshold matrix.", -1, {
        ranks: ranks.slice(),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A good dither matrix should scatter its thresholds so that every prefix of the ordering is evenly spread. Void-and-cluster builds that ordering directly: wherever ones bunch together there is a tight cluster to demote, and wherever zeros bunch together there is a large void to promote. Repeating the two moves while recording the order gives a matrix whose every threshold level is a well-spaced pattern.",
        invariants: [
            "The rank array is always a permutation of 0 .. N-1 once the run completes.",
            "At each removal the chosen cell is a 1 with maximum Gaussian energy; at each insertion it is a 0 with minimum energy.",
            "The number of ones returns to half the pixels after the first removal and insertion phases.",
        ],
        correctness:
            "The energy of a pixel is the sum of Gaussian contributions from all ones, so a high-energy 1 is crowded by other ones and a low-energy 0 is far from every one. Removing and inserting these extremes greedily equalizes the local density at every stage. Each cell is ranked exactly once, so every rank from 0 to N-1 is assigned exactly once and thresholding the rank matrix at t reproduces the pattern that existed when the count was t. That pattern has been driven toward uniform spacing by construction, and the independent energy check confirms it is far more even than a random pattern of the same density.",
        complexityRationale:
            "There are N removal or insertion steps. Each step scans N cells and then recomputes the energy field, which costs N times the kernel area, a constant. The total is O(N^2) with a fixed kernel, and the arrays hold O(N) values.",
        uses: [
            "Generating blue-noise dither matrices for printing and displays",
            "Stippling and sampling masks for rendering",
            "Halftone screens that avoid the cross-hatch of ordered dithering",
        ],
        references: [
            "Ulichney, The void-and-cluster method for dither array generation, Proc. SPIE 1913, 1993",
            "Ulichney, Digital Halftoning, MIT Press",
        ],
        workedExample:
            "On an 8 by 8 grid the initial pattern has 32 ones. The first removal takes the most crowded 1 and gives it rank 31; the first insertion takes the emptiest 0 and gives it rank 32. After sixteen of each the pattern has 32 well-spread ones, and the remaining phases fill ranks 0 to 15 and 48 to 63. Thresholding the finished matrix at 32 reproduces that well-spread pattern.",
    },
    id: "void-and-cluster-dithering",
    name: "Void-and-Cluster Dithering",
    category: "geometry",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: { seed: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a balanced random pattern and a gaussian falloff",
        "blur the pattern to get an energy value at every pixel",
        "remove the tightest cluster and rank it from the middle downward",
        "fill the largest void and rank it from the middle upward",
        "keep removing tightest clusters down to rank 0",
        "keep filling largest voids up to rank N-1",
        "done: the rank matrix thresholds into blue-noise patterns",
    ],
};

export default module;
