/**
 * depth-peeling.ts - Depth Peeling for Order-Independent Transparency
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Alpha blending is order dependent, yet a fragment list has no guaranteed
 * order. Depth peeling recovers the correct order without sorting the whole
 * list: each pass keeps, for every pixel, the nearest fragment that is deeper
 * than the previous pass's bound, blends it, and raises the bound to its depth.
 * After k passes every pixel has consumed its k nearest fragments, so the
 * front-to-back composition is exact. The number of passes is the largest
 * number of fragments that land on one pixel.
 *
 * The front-to-back blend keeps a running premultiplied color C and opacity A:
 *
 *   C' = C + (1 - A) * a * c
 *   A' = A + (1 - A) * a
 *
 * which equals the usual over-operator applied from the back to the front.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * F) for F fragments and P passes (P bounded by the max overlap)
 *   Space: O(F) for the fragment lists and the per-pixel accumulators
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per pixel, one column per fragment of that pixel sorted by
 *     depth, labeled with depth and opacity.
 *   - The fragment blended in this step is YELLOW (comparing).
 *   - Fragments already blended are GREEN (sorted); the rest stay GRAY.
 *   - meta carries the depth bound, the composed color, and the pass number.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Fragment {
    pixel: number;
    depth: number;
    color: number;
    alpha: number;
}

interface Task {
    fragments?: Fragment[];
    pixels?: number;
}

const DEFAULT_FRAGMENTS: Fragment[] = [
    { pixel: 0, depth: 0.9, color: 40, alpha: 0.5 },
    { pixel: 0, depth: 0.2, color: 220, alpha: 0.6 },
    { pixel: 0, depth: 0.5, color: 120, alpha: 0.4 },
    { pixel: 1, depth: 0.7, color: 200, alpha: 0.5 },
    { pixel: 1, depth: 0.1, color: 60, alpha: 0.8 },
    { pixel: 2, depth: 0.3, color: 160, alpha: 0.9 },
];

function normalize(input: unknown): { fragments: Fragment[]; pixels: number } {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.fragments) && task.fragments.length > 0 ? task.fragments : DEFAULT_FRAGMENTS;
    const cleaned = raw
        .filter((fragment) => fragment && Number.isFinite(fragment.depth))
        .map((fragment) => ({
            pixel: Math.max(0, Math.floor(Number(fragment.pixel) || 0)),
            depth: Number(fragment.depth),
            color: Math.max(0, Math.min(255, Math.floor(Number(fragment.color) || 0))),
            alpha: Math.max(0, Math.min(1, Number(fragment.alpha) || 0)),
        }))
        .slice(0, 24);
    const fragments = cleaned.length > 0 ? cleaned : DEFAULT_FRAGMENTS.map((fragment) => ({ ...fragment }));
    const maxPixel = Math.max(...fragments.map((fragment) => fragment.pixel));
    const pixels = Number.isFinite(task.pixels)
        ? Math.max(1, Math.min(6, Math.floor(Number(task.pixels))))
        : maxPixel + 1;
    return {
        fragments: fragments.map((fragment) => ({ ...fragment, pixel: Math.min(fragment.pixel, pixels - 1) })),
        pixels,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { fragments, pixels } = normalize(input);
    const byPixel: Fragment[][] = Array.from({ length: pixels }, () => []);
    fragments.forEach((fragment) => {
        (byPixel[fragment.pixel] as Fragment[]).push(fragment);
    });
    byPixel.forEach((list) => list.sort((a, b) => a.depth - b.depth));

    // Global index of each fragment in the sorted per-pixel order.
    const order: Array<Array<{ fragment: Fragment; id: number }>> = [];
    let nextId = 0;
    for (const list of byPixel) {
        const row: Array<{ fragment: Fragment; id: number }> = [];
        for (const fragment of list) row.push({ fragment, id: nextId++ });
        order.push(row);
    }

    const consumed = new Set<number>();
    const bound = new Array<number>(pixels).fill(-Infinity);
    const color = new Array<number>(pixels).fill(0);
    const opacity = new Array<number>(pixels).fill(0);
    const peelOrder: number[][] = [];
    let pass = 0;
    let activeId = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        order.forEach((row, pixel) => {
            row.forEach(({ fragment, id }, col) => {
                let state: EntityState = "idle";
                if (id === activeId) state = "comparing";
                else if (consumed.has(id)) state = "sorted";
                entities.push({
                    id: `fragment-${id}`,
                    type: "cell" as const,
                    label: `d${fragment.depth.toFixed(2)} a${fragment.alpha.toFixed(1)}`,
                    value: fragment.color,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: pixel,
                        col,
                        depth: fragment.depth,
                        alpha: fragment.alpha,
                        color: fragment.color,
                        composed: opacity[pixel]! >= 0.999,
                    },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: pixels,
                cols: Math.max(1, ...order.map((row) => row.length)),
                pass,
                bound: bound.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : -1)),
                color: color.map((value) => Number(value.toFixed(6))),
                opacity: opacity.map((value) => Number(value.toFixed(6))),
                composed: color.map((value, pixel) =>
                    `${Math.round(value)}@${(opacity[pixel] as number).toFixed(3)}`,
                ),
                peelOrder: peelOrder.map((layer) => [...layer]),
                ...extra,
            },
        };
    };

    yield frame(`Gather ${fragments.length} fragment(s) over ${pixels} pixel(s).`, 0, {
        fragments: fragments.map((fragment) => `${fragment.pixel}:${fragment.depth}`),
    });
    yield frame("Set every pixel's depth bound to the near plane.", 1, {
        bound: new Array<number>(pixels).fill(-1),
    });

    for (;;) {
        yield frame(`Peel pass ${pass}: keep the nearest fragment past each bound.`, 2, { pass });
        const picked: Array<{ pixel: number; id: number }> = [];
        for (let pixel = 0; pixel < pixels; pixel += 1) {
            const candidate = (order[pixel] ?? []).find(
                ({ id, fragment }) => !consumed.has(id) && fragment.depth >= (bound[pixel] as number),
            );
            if (!candidate) {
                activeId = -1;
                yield frame(`Pixel ${pixel}: nothing remains deeper than ${bound[pixel]}.`, 3, { pixel });
                continue;
            }
            activeId = candidate.id;
            yield frame(
                `Pixel ${pixel}: nearest remaining is depth ${candidate.fragment.depth} (bound ${bound[pixel] === -Infinity ? "near" : bound[pixel]}).`,
                3,
                { pixel, picked: candidate.id },
            );
            const alpha = candidate.fragment.alpha;
            const previous = opacity[pixel] as number;
            color[pixel] = (color[pixel] as number) + (1 - previous) * alpha * candidate.fragment.color;
            opacity[pixel] = previous + (1 - previous) * alpha;
            bound[pixel] = candidate.fragment.depth;
            consumed.add(candidate.id);
            picked.push({ pixel, id: candidate.id });
            yield frame(
                `Blend depth ${candidate.fragment.depth}: color ${(color[pixel] as number).toFixed(2)}, opacity ${(opacity[pixel] as number).toFixed(3)}.`,
                4,
                { pixel, picked: candidate.id },
            );
            yield frame(`Raise the bound of pixel ${pixel} to ${candidate.fragment.depth}.`, 5, {
                pixel,
                bound: candidate.fragment.depth,
            });
        }
        if (picked.length === 0) {
            yield frame("No fragment was peeled, so the image is complete.", 7, { pass });
            break;
        }
        peelOrder.push(picked.map((entry) => entry.id));
        pass += 1;
        activeId = -1;
        yield frame(`Remove the ${picked.length} peeled fragment(s) and start the next pass.`, 6, {
            pass,
            peeled: picked.map((entry) => entry.id),
        });
    }

    yield frame(
        `Return the composed image: ${color.map((value, pixel) => `${Math.round(value)}@${(opacity[pixel] as number).toFixed(2)}`).join(", ")}.`,
        8,
        { passes: pass },
    );
}

const module: AlgorithmModule = {
    id: "depth-peeling",
    name: "Depth Peeling",
    category: "computer-graphics",
    complexity: { time: "O(P * F)", space: "O(F)" },
    defaultInput: { fragments: DEFAULT_FRAGMENTS, pixels: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "gather every fragment with its pixel, depth, color, and opacity",
        "set the depth bound of each pixel to the near plane",
        "repeat for the next peel layer",
        "for each pixel, find the nearest remaining fragment at or beyond the bound",
        "blend that fragment into the pixel color front to back",
        "raise the bound to the blended depth",
        "remove the blended fragments and start the next peel",
        "until no fragment remains",
        "return the composed image and the number of peels",
    ],
    education: {
        intuition:
            "Transparency is order dependent: red over blue is not blue over red. Sorting every fragment is expensive and awkward on a GPU, but the depth buffer already knows how to find the nearest surface. Peel that nearest layer off, blend it, and ask again for the next nearest. Each pass is one depth test, and after as many passes as the deepest pixel is thick, the blend is exactly the sorted one.",
        invariants: [
            "After pass k, every pixel has blended its k nearest fragments in increasing depth.",
            "A pixel's bound equals the depth of the last fragment blended there.",
            "Each fragment is blended exactly once.",
            "The final opacity is 1 - the product of (1 - alpha) over the pixel's fragments.",
        ],
        correctness:
            "Within a pixel the fragments are peeled in increasing depth because each pass selects the minimum depth above the current bound. The front-to-back accumulation expands to the over-operator applied from the back to the front: the weight of a fragment is its alpha times the product of (1 - alpha) of every fragment in front of it, which is exactly the contribution it would receive in a sorted back-to-front blend. Once a pass selects nothing, every fragment of every pixel has been consumed, so the composition is complete.",
        complexityRationale:
            "Each pass scans each pixel's remaining fragments once, and the number of passes is bounded by the largest number of fragments on a single pixel, so the work is at most O(P * F). The fragment lists, the per-pixel accumulators, and the depth bounds all scale with the number of pixels and fragments.",
        uses: [
            "Correct transparency in real-time renderers without sorting",
            "Volumetric and particle rendering where fragments arrive unordered",
            "Reference images for validating faster approximate transparency",
        ],
        references: [
            "Everitt, C., 'Interactive Order-Independent Transparency', NVIDIA technical report, 2001",
            "Mammen, A., 'Transparency Sorting', in GPU Pro",
            "Porter, T. and Duff, T., 'Compositing Digital Images', SIGGRAPH 1984",
        ],
        workedExample:
            "Pixel 0 has fragments at depths 0.2 (alpha 0.6), 0.5 (alpha 0.4), and 0.9 (alpha 0.5). Pass one blends 0.2, pass two blends 0.5, pass three blends 0.9, and pass four finds nothing. The final opacity is 1 - 0.4 * 0.6 * 0.5 = 0.88.",
    },
};

export default module;
