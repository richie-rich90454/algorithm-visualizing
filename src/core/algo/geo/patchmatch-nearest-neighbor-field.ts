/**
 * patchmatch-nearest-neighbor-field.ts – Randomized nearest-neighbor field.
 * Matches are initialized at random, then improved by propagating good
 * matches from scanned neighbors and by a shrinking random search around the
 * current best. Time O(iterations*rows*cols*patchArea*log(maxSide)),
 * Space O(rows*cols).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Match {
    r: number;
    c: number;
    d: number;
}

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function defaultA(): number[][] {
    return Array.from({ length: 6 }, (_, r) =>
        Array.from({ length: 6 }, (_, c) => ((r * 6 + c) % 7) * 20 + 30),
    );
}

function defaultB(): number[][] {
    return Array.from({ length: 6 }, (_, r) =>
        Array.from({ length: 6 }, (_, c) => {
            const rr = (r + 1) % 6;
            const cc = (c + 2) % 6;
            return ((rr * 6 + cc) % 7) * 20 + 30;
        }),
    );
}

function patchDistance(
    a: number[][],
    b: number[][],
    ar: number,
    ac: number,
    br: number,
    bc: number,
    patchRadius: number,
): number {
    const rowsA = a.length;
    const colsA = a[0]?.length ?? 0;
    const rowsB = b.length;
    const colsB = b[0]?.length ?? 0;
    let sum = 0;
    let count = 0;
    for (let dr = -patchRadius; dr <= patchRadius; dr += 1) {
        for (let dc = -patchRadius; dc <= patchRadius; dc += 1) {
            const av = a[clamp(ar + dr, 0, rowsA - 1)]?.[clamp(ac + dc, 0, colsA - 1)] ?? 0;
            const bv = b[clamp(br + dr, 0, rowsB - 1)]?.[clamp(bc + dc, 0, colsB - 1)] ?? 0;
            sum += (av - bv) * (av - bv);
            count += 1;
        }
    }
    return count > 0 ? sum / count : 0;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            a?: number[][];
            b?: number[][];
            patchRadius?: number;
            iterations?: number;
            seed?: number;
        } | null) ?? {};
    const a = task.a ?? defaultA();
    const b = task.b ?? defaultB();
    const patchRadius = clamp(Math.floor(task.patchRadius ?? 1), 1, 2);
    const iterations = clamp(Math.floor(task.iterations ?? 2), 1, 3);
    const seed = task.seed ?? 12345;
    const rowsA = a.length;
    const colsA = a[0]?.length ?? 0;
    const rowsB = b.length;
    const colsB = b[0]?.length ?? 0;
    const rng = makeRng(seed);
    const nnf: Match[][] = Array.from({ length: rowsA }, () =>
        Array.from({ length: colsA }, () => ({ r: 0, c: 0, d: 0 })),
    );
    const cell = 22;
    const size = 18;
    let step = 0;

    const snapshot = (
        current: [number, number] | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualFrame["edges"] = [];
        let matchForCurrent: [number, number] | null = null;
        for (let r = 0; r < rowsA; r += 1) {
            for (let c = 0; c < colsA; c += 1) {
                const isCurrent = current !== null && current[0] === r && current[1] === c;
                const match = nnf[r]?.[c] ?? { r: 0, c: 0, d: 0 };
                if (isCurrent) matchForCurrent = [match.r, match.c];
                entities.push({
                    id: `a-${r}-${c}`,
                    type: "cell" as const,
                    label: String(a[r]?.[c] ?? 0),
                    value: a[r]?.[c] ?? 0,
                    state: isCurrent ? "active" : "unvisited",
                    x: c * cell,
                    y: r * cell,
                    width: size,
                    height: size,
                    metadata: {
                        row: r,
                        col: c,
                        matchR: match.r,
                        matchC: match.c,
                        distance: Number(match.d.toFixed(6)),
                    },
                });
            }
        }
        for (let r = 0; r < rowsB; r += 1) {
            for (let c = 0; c < colsB; c += 1) {
                const isMatched = matchForCurrent !== null && matchForCurrent[0] === r && matchForCurrent[1] === c;
                entities.push({
                    id: `b-${r}-${c}`,
                    type: "cell" as const,
                    label: String(b[r]?.[c] ?? 0),
                    value: b[r]?.[c] ?? 0,
                    state: isMatched ? "comparing" : "unvisited",
                    x: (colsA + 1 + c) * cell,
                    y: r * cell,
                    width: size,
                    height: size,
                    metadata: { row: r, col: c },
                });
            }
        }
        if (current !== null) {
            const match = nnf[current[0]]?.[current[1]];
            if (match) {
                edges.push({
                    id: `edge-${current[0]}-${current[1]}`,
                    sourceId: `a-${current[0]}-${current[1]}`,
                    targetId: `b-${match.r}-${match.c}`,
                    label: match.d.toFixed(2),
                    state: "comparing" as EntityState,
                    directed: true,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                rowsA,
                colsA,
                rowsB,
                colsB,
                patchRadius,
                iterations,
                seed,
                ...meta,
            },
        };
    };

    for (let r = 0; r < rowsA; r += 1) {
        for (let c = 0; c < colsA; c += 1) {
            const mr = Math.floor(rng() * rowsB);
            const mc = Math.floor(rng() * colsB);
            const d = patchDistance(a, b, r, c, mr, mc, patchRadius);
            (nnf[r] as Match[])[c] = { r: mr, c: mc, d };
        }
    }
    yield snapshot(null, `Initialize every patch with a random match (seed ${seed}).`, 0);

    for (let iter = 0; iter < iterations; iter += 1) {
        const reverse = iter % 2 === 1;
        yield snapshot(null, `Scan pass ${iter + 1}${reverse ? " (reverse)" : " (forward)"}.`, 1, {
            iteration: iter,
            reverse,
        });
        for (let ri = 0; ri < rowsA; ri += 1) {
            const r = reverse ? rowsA - 1 - ri : ri;
            for (let ci = 0; ci < colsA; ci += 1) {
                const c = reverse ? colsA - 1 - ci : ci;
                const current = nnf[r]?.[c];
                if (!current) continue;

                const candidates: Array<[number, number]> = [];
                if (reverse) {
                    if (r + 1 < rowsA) {
                        const n = nnf[r + 1]?.[c];
                        if (n) candidates.push([n.r, n.c]);
                    }
                    if (c + 1 < colsA) {
                        const n = nnf[r]?.[c + 1];
                        if (n) candidates.push([n.r, n.c]);
                    }
                } else {
                    if (r - 1 >= 0) {
                        const n = nnf[r - 1]?.[c];
                        if (n) candidates.push([n.r, n.c]);
                    }
                    if (c - 1 >= 0) {
                        const n = nnf[r]?.[c - 1];
                        if (n) candidates.push([n.r, n.c]);
                    }
                }
                for (const [pr, pc] of candidates) {
                    const d = patchDistance(a, b, r, c, pr, pc, patchRadius);
                    if (d < current.d) {
                        current.r = pr;
                        current.c = pc;
                        current.d = d;
                    }
                }
                yield snapshot([r, c], `Propagate neighbor matches into patch (${r}, ${c}).`, 2, {
                    row: r,
                    col: c,
                    distance: Number(current.d.toFixed(4)),
                });

                let radius = Math.max(rowsB, colsB);
                while (radius >= 1) {
                    const nr = clamp(
                        current.r + Math.floor((rng() * 2 - 1) * radius),
                        0,
                        rowsB - 1,
                    );
                    const nc = clamp(
                        current.c + Math.floor((rng() * 2 - 1) * radius),
                        0,
                        colsB - 1,
                    );
                    const d = patchDistance(a, b, r, c, nr, nc, patchRadius);
                    if (d < current.d) {
                        current.r = nr;
                        current.c = nc;
                        current.d = d;
                    }
                    radius = Math.floor(radius / 2);
                }
                yield snapshot([r, c], `Refine patch (${r}, ${c}) with a shrinking random search.`, 3, {
                    row: r,
                    col: c,
                    distance: Number(current.d.toFixed(4)),
                });

                yield snapshot(
                    [r, c],
                    `Keep the best match for patch (${r}, ${c}): distance ${current.d.toFixed(2)}.`,
                    4,
                    { row: r, col: c, matchR: current.r, matchC: current.c },
                );
            }
        }
    }

    const total = nnf.flat().reduce((sum, match) => sum + match.d, 0);
    yield snapshot(null, `Nearest-neighbor field complete: total distance ${total.toFixed(2)}.`, 5, {
        totalDistance: Number(total.toFixed(4)),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Finding the best matching patch for every pixel by brute force is expensive, but good matches are contagious: if a patch matches well at one location, its neighbors often match well at neighboring locations. PatchMatch starts from random matches, then alternates between propagating matches from already-visited neighbors and probing random locations at shrinking radii. A few passes usually get close to the exact field.",
        invariants: [
            "Every stored match is a valid patch coordinate in the second image.",
            "A match is replaced only when its patch distance is strictly smaller.",
            "The stored distance always equals the patch distance of the stored match.",
        ],
        correctness:
            "The field is a local search over a finite candidate set, so it terminates: propagation examines at most two neighbors and the random search halves its radius each round. Each update is guarded by a strict decrease in patch distance, so the stored distance is non-increasing and can never fall below the true minimum. The final field is therefore a valid upper bound on the exact nearest-neighbor distance for every patch; the algorithm is approximate because random search can miss the global optimum.",
        complexityRationale:
            "Each of the rows*cols patches performs O(1) propagation checks and O(log(maxSide)) random probes per pass, and every distance evaluation costs patchArea, giving O(iterations*rows*cols*patchArea*log(maxSide)). The field itself is rows*cols matches, so space is O(rows*cols).",
        uses: [
            "Stereo correspondence and depth estimation",
            "Image inpainting and texture synthesis",
            "Structure-aware image editing and retargeting",
        ],
        references: [
            "Barnes et al., PatchMatch: A Randomized Correspondence Algorithm for Structural Image Editing, SIGGRAPH (2009)",
            "Barnes et al., The Generalized PatchMatch Correspondence Algorithm, ECCV (2010)",
        ],
        workedExample:
            "On a 6x6 image with patch radius 1, a patch has 9 values. A random match might have distance 900. A neighbor that already matches well proposes its own match, which could drop the distance to 40, and a random probe at radius 3 might find one at 12. After two passes most patches sit at their exact minimum, and none can report a distance below it.",
    },
    id: "patchmatch-nearest-neighbor-field",
    name: "PatchMatch Nearest-Neighbor Field",
    category: "geometry",
    complexity: {
        time: "O(iterations * rows * cols * patchArea * log(maxSide))",
        space: "O(rows * cols)",
    },
    defaultInput: { a: defaultA(), b: defaultB(), patchRadius: 1, iterations: 2, seed: 12345 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize every patch with a random match",
        "for each scan pass",
        "propagate the matches of already-scanned neighbors",
        "refine with a random search of shrinking radius",
        "keep a candidate only when it lowers the distance",
        "done: an approximate nearest-neighbor field",
    ],
};

export default module;
