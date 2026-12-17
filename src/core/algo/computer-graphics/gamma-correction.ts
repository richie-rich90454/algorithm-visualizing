/**
 * gamma-correction.ts – sRGB Gamma Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Convert linear-light intensities into display-encoded values. Human vision
 * is more sensitive to ratios of light than to absolute differences, and
 * displays expect a nonlinear signal, so the linear value v is mapped through
 * the sRGB transfer function before it is shown:
 *
 *   encode(v) = 12.92·v                                   if v ≤ 0.0031308
 *   encode(v) = 1.055·v^(1/2.4) − 0.055                   otherwise
 *
 * The small linear segment keeps the curve continuous and its slope finite
 * near black; the power segment approximates a perceptual response.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n intensities
 *   Space: O(n) for the encoded output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar is one intensity; its label is the encoded value.
 *   - The value being converted is YELLOW (comparing).
 *   - Converted values turn GREEN (sorted); pending values stay GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mapping is monotone nondecreasing on [0, 1].
 *   - encode(0) = 0 and encode(1) = 1.
 *   - encode(v) ≥ v for v in [0, 1], so midtones brighten.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GammaInput {
    values?: number[];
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
    const task = (input as GammaInput | null) ?? {};
    const linear: number[] = (task.values ?? [0, 0.02, 0.1, 0.25, 0.5, 0.75, 1]).map(Number);
    const encoded: number[] = new Array<number>(linear.length).fill(Number.NaN);
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(
            encoded.map((value, index) => (Number.isFinite(value) ? value : (linear[index] ?? 0))),
            states,
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            encoded: encoded.map((value) =>
                Number.isFinite(value) ? Number(value.toFixed(6)) : -1,
            ),
            ...meta,
        },
    });

    yield emit(`Take ${linear.length} linear-light intensities.`, 0, new Map(), {
        count: linear.length,
    });

    for (let index = 0; index < linear.length; index += 1) {
        const raw = linear[index] ?? 0;
        const current = new Map<number, EntityState>([[index, "comparing"]]);
        yield emit(`Convert intensity ${index} = ${raw}.`, 1, current, { index, linear: raw });

        const value = Math.min(1, Math.max(0, raw));
        yield emit(`Clamp ${raw} into [0, 1] → ${value}.`, 2, current, { index, clamped: value });

        yield emit(`Is ${value} ≤ 0.0031308? ${value <= 0.0031308 ? "yes" : "no"}.`, 3, current, {
            index,
            lowBranch: value <= 0.0031308,
        });

        let result: number;
        if (value <= 0.0031308) {
            result = 12.92 * value;
            yield emit(`Linear segment: 12.92 · ${value} = ${result.toFixed(6)}.`, 3, current, {
                index,
                encoded: Number(result.toFixed(6)),
            });
        } else {
            result = 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
            yield emit(
                `Power curve: 1.055 · ${value}^(1/2.4) − 0.055 = ${result.toFixed(6)}.`,
                3,
                current,
                {
                    index,
                    encoded: Number(result.toFixed(6)),
                },
            );
        }

        encoded[index] = result;
        yield emit(
            `Store ${result.toFixed(6)} as the display value of ${index}.`,
            4,
            new Map([[index, "sorted"]]),
            {
                index,
                encoded: Number(result.toFixed(6)),
            },
        );
    }

    yield emit("Return the display-ready values.", 5, new Map(), {
        values: encoded.map((value) => Number(value.toFixed(6))),
    });
}

const module: AlgorithmModule = {
    id: "gamma-correction",
    name: "Gamma Correction (sRGB)",
    category: "computer-graphics",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { values: [0, 0.02, 0.1, 0.25, 0.5, 0.75, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "take the linear-light intensity values",
        "for each value v",
        "clamp v into [0, 1]",
        "if v is at most 0.0031308 use the linear segment 12.92 times v, otherwise use 1.055 times v^(1/2.4) minus 0.055",
        "store the encoded value",
        "return the display-ready values",
    ],
    education: {
        intuition:
            "Linear light is physically natural but perceptually wasteful: half the code values would carry very little visible difference. Gamma encoding spreads values according to how the eye responds, so dark tones get more precision. It is the difference between averaging in the wrong space and shading in the right one.",
        invariants: [
            "The two branches meet at v = 0.0031308 with equal value and nearly equal slope.",
            "The output is monotone nondecreasing in the input.",
            "Every input in [0, 1] maps into [0, 1].",
        ],
        correctness:
            "For v below the threshold the function is the linear segment; above it the power segment. Continuity follows from the standard sRGB constants, which were chosen so that 12.92·0.0031308 equals 1.055·0.0031308^(1/2.4) − 0.055. Clamping first guarantees the exponent is applied to a nonnegative base, so the result is always defined and lies in [0, 1].",
        complexityRationale:
            "Each intensity is processed once with constant work, so the time is linear. The encoded output mirrors the input, so the space is linear as well.",
        uses: [
            "Writing framebuffer values for display",
            "Texture import and export pipelines",
            "Correct blending and antialiasing in perceptual space",
        ],
        references: [
            "IEC 61966-2-1:1999, Multimedia systems and equipment – color measurement and management – Part 2-1: Default RGB color space – sRGB",
            "Poynton, Digital Video and HD: Algorithms and Interfaces",
            "Gustafson et al., 'The sRGB Color Space' in color Engineering",
        ],
        workedExample:
            "For v = 0.5 a linear display would show 0.5, but the eye under-reports midtones. The sRGB curve gives 1.055·0.5^(1/2.4) − 0.055 ≈ 0.735, a visibly brighter mid-gray. At v = 0.002 the value stays on the linear branch: 12.92·0.002 = 0.02584.",
    },
};

export default module;
