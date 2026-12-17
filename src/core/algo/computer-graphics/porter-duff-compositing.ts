/**
 * porter-duff-compositing.ts - Porter-Duff Alpha Compositing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Compositing combines a source layer over a destination layer. Porter and
 * Duff describe every operator with two blending factors, Fo for the source
 * and Fb for the destination, applied to premultiplied colors:
 *
 *   co = as·Cs·Fo + ad·Cd·Fb
 *   ao = as·Fo + ad·Fb
 *
 * The factors select which parts of each layer survive. For source-over,
 * Fo = 1 and Fb = 1 - as: the source is drawn everywhere and the destination
 * shows through where the source is transparent. Source-in keeps only the
 * source where the destination is opaque (Fo = ad, Fb = 0), and the xor
 * operator keeps each layer where the other is absent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(O · P) for O operators and P pixels
 *   Space: O(P) for the per-operator results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row 0 is the destination layer, row 1 the source layer, row 2 the
 *     composite of the current operator.
 *   - The current pixel is YELLOW (comparing); finished pixels are GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Pixel {
    color: number;
    alpha: number;
}

interface Operator {
    name: string;
    fo: (sourceAlpha: number, destAlpha: number) => number;
    fb: (sourceAlpha: number, destAlpha: number) => number;
}

const OPERATORS: Operator[] = [
    { name: "over", fo: () => 1, fb: (as) => 1 - as },
    { name: "in", fo: (_as, ad) => ad, fb: () => 0 },
    { name: "out", fo: (_as, ad) => 1 - ad, fb: () => 0 },
    { name: "atop", fo: (_as, ad) => ad, fb: (as) => 1 - as },
    { name: "xor", fo: (_as, ad) => 1 - ad, fb: (as) => 1 - as },
];

const DEFAULT_DESTINATION: Pixel[] = [
    { color: 0.2, alpha: 1 },
    { color: 0.6, alpha: 0.5 },
    { color: 0.9, alpha: 0.25 },
    { color: 0.4, alpha: 0 },
];

const DEFAULT_SOURCE: Pixel[] = [
    { color: 0.8, alpha: 0.5 },
    { color: 0.1, alpha: 0.75 },
    { color: 0.3, alpha: 1 },
    { color: 0.7, alpha: 0.6 },
];

function normalizeLayer(value: unknown, fallback: Pixel[]): Pixel[] {
    if (!Array.isArray(value) || value.length === 0) return fallback.map((pixel) => ({ ...pixel }));
    return value.map((entry) => {
        const pixel = (entry as Partial<Pixel> | null) ?? {};
        const color = Number.isFinite(pixel.color)
            ? Math.max(0, Math.min(1, Number(pixel.color)))
            : 0;
        const alpha = Number.isFinite(pixel.alpha)
            ? Math.max(0, Math.min(1, Number(pixel.alpha)))
            : 0;
        return { color, alpha };
    });
}

function label(pixel: Pixel): string {
    return `${pixel.color.toFixed(2)}@${pixel.alpha.toFixed(2)}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { destination?: unknown; source?: unknown } | null) ?? {};
    const destination = normalizeLayer(task.destination, DEFAULT_DESTINATION);
    const source = normalizeLayer(task.source, DEFAULT_SOURCE);
    const pixels = Math.max(1, Math.min(destination.length, source.length));
    const dest = destination.slice(0, pixels);
    const src = source.slice(0, pixels);
    const composite: Pixel[] = dest.map(() => ({ color: 0, alpha: 0 }));
    const results: Record<string, Array<{ color: number; alpha: number }>> = {};
    let operatorName = OPERATORS[0]?.name ?? "over";
    let current = -1;
    let fo = 0;
    let fb = 0;
    let step = 0;

    const copyResults = (): Record<string, Array<{ color: number; alpha: number }>> =>
        Object.fromEntries(
            Object.entries(results).map(([name, list]) => [
                name,
                list.map((pixel) => ({ ...pixel })),
            ]),
        );

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < pixels; col += 1) {
                const pixel = row === 0 ? dest[col] : row === 1 ? src[col] : composite[col];
                const done = row === 2 && col <= current;
                const state: EntityState =
                    row === 2 && col === current ? "comparing" : done ? "sorted" : "idle";
                entities.push({
                    id: `pixel-${row}-${col}`,
                    type: "cell",
                    label: label(pixel ?? { color: 0, alpha: 0 }),
                    value: pixel?.color ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        layer: row === 0 ? "destination" : row === 1 ? "source" : "result",
                        alpha: pixel?.alpha ?? 0,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                operator: operatorName,
                pixel: current,
                fo,
                fb,
                alphaOut: composite[current]?.alpha ?? 0,
                colorOut: composite[current]?.color ?? 0,
                operators: OPERATORS.map((operator) => operator.name),
                results: copyResults(),
                ...extra,
            },
        };
    };

    yield frame(`Read ${pixels} destination pixel(s) and ${pixels} source pixel(s).`, 0);

    for (const operator of OPERATORS) {
        operatorName = operator.name;
        current = -1;
        composite.forEach((pixel) => {
            pixel.color = 0;
            pixel.alpha = 0;
        });
        results[operator.name] = [];
        yield frame(`Apply the ${operator.name} operator.`, 1);

        for (let index = 0; index < pixels; index += 1) {
            current = index;
            const s = src[index] as Pixel;
            const d = dest[index] as Pixel;
            yield frame(`Pixel ${index}: source ${label(s)}, destination ${label(d)}.`, 1, {
                sourceColor: s.color,
                sourceAlpha: s.alpha,
                destColor: d.color,
                destAlpha: d.alpha,
            });

            fo = operator.fo(s.alpha, d.alpha);
            yield frame(`Source factor Fo = ${fo.toFixed(4)} for ${operator.name}.`, 1);
            fb = operator.fb(s.alpha, d.alpha);
            yield frame(`Destination factor Fb = ${fb.toFixed(4)} for ${operator.name}.`, 1);

            const premultiplied = s.alpha * s.color * fo + d.alpha * d.color * fb;
            yield frame(
                `Premultiplied color = ${s.alpha}·${s.color}·${fo.toFixed(4)} + ${d.alpha}·${d.color}·${fb.toFixed(4)} = ${premultiplied.toFixed(4)}.`,
                1,
                { premultiplied },
            );

            const alpha = Math.max(0, Math.min(1, s.alpha * fo + d.alpha * fb));
            yield frame(
                `Output alpha = ${s.alpha}·${fo.toFixed(4)} + ${d.alpha}·${fb.toFixed(4)} = ${alpha.toFixed(4)}.`,
                2,
                {
                    alpha,
                },
            );

            const color = alpha > 1e-12 ? Math.max(0, Math.min(1, premultiplied / alpha)) : 0;
            yield frame(
                alpha > 1e-12
                    ? `Unpremultiply: ${premultiplied.toFixed(4)} / ${alpha.toFixed(4)} = ${color.toFixed(4)}.`
                    : "Output alpha is zero, so the color is set to zero.",
                3,
                { color },
            );

            composite[index] = { color, alpha };
            results[operator.name]?.push({ color, alpha });
            yield frame(`Store pixel ${index} = ${label(composite[index] as Pixel)}.`, 4);
        }
    }

    current = -1;
    yield frame(`Done: ${OPERATORS.length} operator(s) over ${pixels} pixel(s).`, 5);
}

const module: AlgorithmModule = {
    id: "porter-duff-compositing",
    name: "Porter-Duff Compositing",
    category: "computer-graphics",
    complexity: { time: "O(O·P)", space: "O(P)" },
    defaultInput: { destination: DEFAULT_DESTINATION, source: DEFAULT_SOURCE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the destination and source layers",
        "for each Porter-Duff operator; for each pixel: read the source (Cs, as) and destination (Cd, ad) values; source factor Fo follows the operator table; destination factor Fb follows the operator table; premultiplied color co <- as·Cs·Fo + ad·Cd·Fb",
        "output alpha ao <- as·Fo + ad·Fb",
        "if ao > 0, unpremultiply Co <- co / ao, otherwise Co <- 0",
        "store the composited pixel",
        "done: report every operator's output",
    ],
    education: {
        intuition:
            "Compositing is a decision about how much of each layer survives. The source might cover the destination, hide behind it, or intersect it. Porter and Duff noticed that every sensible rule is the same two-term blend with different weights, so a small table of source and destination factors generates all of them. Working in premultiplied color keeps the algebra linear and makes transparency fall out as one more channel.",
        invariants: [
            "The output alpha is a convex combination when the factors are nonnegative, so it stays in [0, 1].",
            "For over, the output alpha is at least each input alpha.",
            "For in and out, the destination factor is zero, so no destination color leaks into the result.",
            "An output alpha of zero forces the output color to zero, avoiding a division by zero.",
        ],
        correctness:
            "Each operator is defined by its pair of factors, and the implementation computes exactly co = as·Cs·Fo + ad·Cd·Fb and ao = as·Fo + ad·Fb before dividing by ao. When ao is positive, multiplying the stored color by ao recovers co, so the premultiplied and non-premultiplied forms describe the same pixel. When ao is zero, both terms are zero because all coefficients are nonnegative, so storing color zero is exact. Hence every stored pixel equals the operator's definition, which the test checks against separate closed forms.",
        complexityRationale:
            "There are O operators and P pixels, and each pixel does a constant number of multiplications and one division, so the time is O(O·P). The result table stores one pixel per operator and pixel, but each operator's list is emitted and the working composite needs only P entries, so the live space is O(P) plus the reported history.",
        uses: [
            "Rendering antialiased vector graphics and text",
            "Layer blending in image editors",
            "Transparency in user-interface drawing APIs",
            "Masking and clipping with alpha channels",
        ],
        references: [
            "T. Porter and T. Duff, Compositing Digital Images, SIGGRAPH 1984",
            "T. Akenine-Möller, E. Haines, N. Hoffman, Real-Time Rendering, Chapter 3",
            "P. Debevec and others, Alpha compositing notes in graphics course material",
        ],
        workedExample:
            "Take a source with color 0.8 and alpha 0.5 over a destination with color 0.2 and alpha 1. For over, Fo = 1 and Fb = 0.5, so ao = 0.5 + 0.5 = 1 and co = 0.5·0.8 + 0.5·0.2 = 0.5, giving color 0.5. For in, Fo = ad = 1 and Fb = 0, so ao = 0.5 and the color stays 0.8: only the source survives, weighted by its own alpha.",
    },
};

export default module;
