/**
 * reinhard-tone-mapping.ts – Reinhard Global Tone Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Compress high-dynamic-range radiance into the displayable range [0, 1).
 * The classic Reinhard operator maps a scaled luminance L to
 *
 *   L' = L / (1 + L)
 *
 * which is monotone, fixes 0, and asymptotically approaches 1 as L grows. Bright
 * regions keep their ordering but lose most of their excess, so a value of 1000
 * and a value of 100 both end up close to white instead of clipping.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n radiance samples
 *   Space: O(n) for the mapped output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar is one radiance sample; its label is the mapped value.
 *   - The sample being mapped is YELLOW (comparing).
 *   - Mapped samples turn GREEN (sorted); pending samples stay GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mapping is strictly increasing on nonnegative input.
 *   - Its output is always in [0, 1), approaching 1 from below.
 *   - Doubling the exposure is the same as doubling every radiance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ToneInput {
    luminance?: number[];
    exposure?: number;
}

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: Number.isFinite(value) ? value.toFixed(3) : "·",
        value: Number.isFinite(value) ? value : 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ToneInput | null) ?? {};
    const radiance: number[] = (task.luminance ?? [0.1, 0.5, 1, 2, 5, 10, 50, 100]).map(Number);
    const exposure = Number.isFinite(task.exposure) ? (task.exposure as number) : 1;
    const mapped: number[] = new Array<number>(radiance.length).fill(Number.NaN);
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(
            mapped.map((value, index) => (Number.isFinite(value) ? value : (radiance[index] ?? 0))),
            states,
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            exposure,
            mapped: mapped.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : -1)),
            ...meta,
        },
    });

    yield emit(
        `Take ${radiance.length} HDR radiance samples with exposure ${exposure}.`,
        0,
        new Map(),
        {
            count: radiance.length,
        },
    );

    for (let index = 0; index < radiance.length; index += 1) {
        const raw = radiance[index] ?? 0;
        const current = new Map<number, EntityState>([[index, "comparing"]]);
        yield emit(`Map radiance L = ${raw}.`, 1, current, { index, radiance: raw });

        const scaled = raw * exposure;
        yield emit(`Scale by exposure: ${raw} · ${exposure} = ${scaled}.`, 2, current, {
            index,
            scaled,
        });

        const compressed = scaled / (1 + scaled);
        yield emit(
            `Compress: ${scaled} / (1 + ${scaled}) = ${compressed.toFixed(6)}.`,
            3,
            current,
            {
                index,
                compressed: Number(compressed.toFixed(6)),
            },
        );

        const clamped = Math.min(1, Math.max(0, compressed));
        yield emit(`Clamp into [0, 1] → ${clamped.toFixed(6)}.`, 4, current, { index, clamped });

        mapped[index] = clamped;
        yield emit(
            `Store ${clamped.toFixed(6)} as the display value of ${index}.`,
            4,
            new Map([[index, "sorted"]]),
            {
                index,
                mapped: Number(clamped.toFixed(6)),
            },
        );
    }

    yield emit("Return the LDR image.", 5, new Map(), {
        values: mapped.map((value) => Number(value.toFixed(6))),
    });
}

const module: AlgorithmModule = {
    id: "reinhard-tone-mapping",
    name: "Reinhard Tone Mapping",
    category: "computer-graphics",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { luminance: [0.1, 0.5, 1, 2, 5, 10, 50, 100], exposure: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "take the HDR radiance values and exposure",
        "for each radiance L",
        "scale it by the exposure",
        "compute L' = L / (1 + L)",
        "clamp L' into [0, 1] and store the mapped value",
        "return the LDR image",
    ],
    education: {
        intuition:
            "A photograph of a window and a lamp can contain radiance thousands of times brighter than the wall, but a screen has about 256 shades per channel. Tone mapping squeezes the huge range into that budget while keeping local ordering. Reinhard's curve does it with one division: very dark values pass through almost unchanged, very bright values pile up just below white.",
        invariants: [
            "The output is in [0, 1) for every nonnegative input.",
            "The map is strictly increasing, so relative order is preserved.",
            "Zero maps to zero and the limit at infinity is one.",
        ],
        correctness:
            "For L ≥ 0, 1 + L ≥ 1, so L/(1+L) ≥ 0 and L/(1+L) < 1. Its derivative 1/(1+L)² is positive, so the mapping is strictly increasing and injective. As L grows, L/(1+L) → 1. Exposure is applied before the curve, so scaling all radiances by e is identical to setting exposure to e, which justifies the single multiply.",
        complexityRationale:
            "Each sample needs one multiply, one add, and one divide, all constant time, for O(n) total. The mapped values are stored alongside the input, O(n) space.",
        uses: [
            "HDR image and video display",
            "Game engine post-processing",
            "Computational photography and exposure fusion",
        ],
        references: [
            "Reinhard, Stark, Shirley, and Ferwerda, 'Photographic Tone Reproduction for Digital Images', SIGGRAPH 2002",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering",
            "Banterle et al., Advanced High Dynamic Range Imaging",
        ],
        workedExample:
            "With exposure 1: L = 0.5 maps to 0.5/1.5 ≈ 0.333; L = 2 maps to 2/3 ≈ 0.667; L = 100 maps to 100/101 ≈ 0.990. The 200× ratio between 0.5 and 100 becomes a 3× ratio on screen, but the ordering is untouched.",
    },
};

export default module;
