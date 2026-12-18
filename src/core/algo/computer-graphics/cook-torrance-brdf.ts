/**
 * cook-torrance-brdf.ts - Cook-Torrance Microfacet BRDF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rough surface is modeled as a field of tiny mirrors. For each incident
 * direction l with v the view direction and h = normalize(l + v):
 *
 *   D = a² / (pi · ((N·H)² (a² - 1) + 1)²)      GGX normal distribution
 *   G = G1(N·L) · G1(N·V)                        Smith geometry
 *   F = F0 + (1 - F0)(1 - V·H)^5                 Schlick Fresnel
 *   specular = D·G·F / (4 (N·L)(N·V))
 *   diffuse  = (1 - F)(1 - metallic) · albedo / pi
 *
 * with a = roughness². The module sweeps the incident angle at a fixed view
 * direction along the surface normal and records each term.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S) for S sampled angles
 *   Space: O(S) for the reflectance curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per incident angle; its value is the total BRDF.
 *   - The angle being evaluated is YELLOW (comparing).
 *   - Evaluated angles are GREEN (sorted); the peak is PURPLE at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEG = Math.PI / 180;

interface Task {
    roughness?: number;
    f0?: number;
    metallic?: number;
    albedo?: number;
    samples?: number;
}

interface Terms {
    theta: number;
    dotNH: number;
    dotNL: number;
    distribution: number;
    geometry: number;
    fresnel: number;
    specular: number;
    diffuse: number;
    brdf: number;
}

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const clamp = (value: unknown, low: number, high: number, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(low, Math.min(high, value))
            : fallback;
    return {
        roughness: clamp(task.roughness, 0.04, 1, 0.5),
        f0: clamp(task.f0, 0, 1, 0.04),
        metallic: clamp(task.metallic, 0, 1, 0),
        albedo: clamp(task.albedo, 0, 1, 0.8),
        samples: Math.floor(clamp(task.samples, 4, 32, 18)),
    };
}

/** Smith geometry masking for one direction. */
function g1(dot: number, k: number): number {
    return dot / (dot * (1 - k) + k);
}

function evaluate(
    thetaDeg: number,
    roughness: number,
    f0: number,
    metallic: number,
    albedo: number,
): Terms {
    const theta = thetaDeg * DEG;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const halfLength = Math.hypot(sin, 1 + cos) || 1;
    const hx = sin / halfLength;
    const hz = (1 + cos) / halfLength;
    const dotNL = Math.max(cos, 0);
    const dotNV = 1;
    const dotNH = hz;
    const dotVH = hz;
    const alpha = roughness * roughness;
    const alpha2 = alpha * alpha;
    const denom = dotNH * dotNH * (alpha2 - 1) + 1;
    const distribution = alpha2 / (Math.PI * denom * denom);
    const k = ((roughness + 1) * (roughness + 1)) / 8;
    const geometry = g1(dotNL, k) * g1(dotNV, k);
    const fresnel = f0 + (1 - f0) * Math.pow(1 - dotVH, 5);
    const specular = dotNL <= 1e-9 ? 0 : (distribution * geometry * fresnel) / (4 * dotNL * dotNV);
    const diffuse = ((1 - fresnel) * (1 - metallic) * albedo) / Math.PI;
    return {
        theta: thetaDeg,
        dotNH,
        dotNL,
        distribution,
        geometry,
        fresnel,
        specular,
        diffuse,
        brdf: specular + diffuse,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { roughness, f0, metallic, albedo, samples } = normalize(input);
    const angles = Array.from({ length: samples }, (_, i) => (i / (samples - 1)) * 89);
    const values = new Array<number>(samples).fill(0);
    const terms: Terms[] = [];
    let step = 0;
    let current = -1;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const peak = values.reduce(
            (best, value, index) => (value > (values[best] ?? 0) ? index : best),
            0,
        );
        const entities: VisualEntity[] = angles.map((angle, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (current === samples && index === peak) state = "pivot";
            else if (index < terms.length) state = "sorted";
            return {
                id: `angle-${index}`,
                type: "bar" as const,
                label: `${angle.toFixed(1)}°`,
                value: values[index] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.max(0, values[index] ?? 0),
                metadata: { index, angle },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                roughness,
                f0,
                metallic,
                albedo,
                samples,
                values: values.map((value) => Number(value.toFixed(9))),
                peak,
                ...extra,
            },
        };
    };

    yield snap("Set the material, the light and view directions, and the angle samples.", 0);
    for (let i = 0; i < samples; i += 1) {
        const theta = angles[i] ?? 0;
        current = i;
        yield snap(
            `Angle ${i}: incident direction at ${theta.toFixed(2)} degrees from the normal.`,
            0,
        );
        if (i === 0) {
            yield snap("Build the light vector l and keep the view vector v along the normal.", 0);
            yield snap("Half vector h = normalize(l + v); form N·L, N·V, N·H, and V·H.", 0);
        }
        const t = evaluate(theta, roughness, f0, metallic, albedo);
        terms.push(t);
        yield snap(
            `GGX normal distribution D = ${t.distribution.toFixed(5)} from N·H = ${t.dotNH.toFixed(4)}.`,
            0,
        );
        yield snap(`Smith geometry G = ${t.geometry.toFixed(5)}.`, 0);
        yield snap(`Schlick Fresnel F = ${t.fresnel.toFixed(5)}.`, 0);
        yield snap(`Specular = D·G·F / (4·N·L·N·V) = ${t.specular.toFixed(5)}.`, 1);
        yield snap(`Diffuse = (1 - F)(1 - metallic)·albedo/pi = ${t.diffuse.toFixed(5)}.`, 2);
        values[i] = t.brdf;
        yield snap(`Store BRDF(${theta.toFixed(2)}°) = ${t.brdf.toFixed(5)}.`, 3, {
            distribution: Number(t.distribution.toFixed(9)),
            geometry: Number(t.geometry.toFixed(9)),
            fresnel: Number(t.fresnel.toFixed(9)),
            specular: Number(t.specular.toFixed(9)),
            diffuse: Number(t.diffuse.toFixed(9)),
        });
    }
    current = samples;
    const peak = values.reduce(
        (best, value, index) => (value > (values[best] ?? 0) ? index : best),
        0,
    );
    yield snap(
        `Done: peak reflectance ${(values[peak] ?? 0).toFixed(5)} at ${(angles[peak] ?? 0).toFixed(1)} degrees.`,
        4,
        { peakValue: Number((values[peak] ?? 0).toFixed(9)) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Real surfaces are bumpy at a scale smaller than a pixel, so a single mirror direction is wrong. The microfacet model says only the tiny facets whose normal bisects the light and view directions reflect toward the eye. A rough surface has few such facets and spreads the highlight, while a smooth one concentrates it. The three terms answer three questions: how many facets point the right way (D), how many are shadowed or masked (G), and how much light each facet reflects (F).",
        invariants: [
            "Every term is nonnegative and the total BRDF is finite.",
            "The Fresnel term lies between F0 and 1 for any angle.",
            "The total BRDF is largest at normal incidence for a fixed view along the normal.",
        ],
        correctness:
            "The Cook-Torrance derivation writes the outgoing radiance as an integral over microfacet normals. Under the assumption that only facets aligned with h contribute, the integral collapses to the product of the facet distribution D, the shadowing-masking fraction G, and the Fresnel reflectance F, divided by 4 (N·L)(N·V) to convert the facet area measure into the solid-angle measure. Adding the diffuse lobe with the energy left after Fresnel reflection gives the complete BRDF used here.",
        complexityRationale:
            "Each angle evaluates a constant number of arithmetic operations, so S samples cost O(S). Storing the reflectance curve and the per-term summaries is O(S).",
        uses: [
            "Physically based rendering of metals and dielectrics",
            "Material authoring in game engines and DCC tools",
            "Teaching microfacet theory and energy conservation",
            "Validating shader implementations against a reference",
        ],
        references: [
            "R. L. Cook and K. E. Torrance, 'A Reflectance Model for Computer Graphics', ACM Transactions on Graphics, 1982",
            "B. Walter, S. R. Marschner, H. Li, and K. E. Torrance, 'Microfacet Models for Refraction through Rough Surfaces', EGSR 2007",
            "Akenine-Möller, Haines, and Hoffman, Real-Time Rendering, Chapter on shading",
        ],
        workedExample:
            "At normal incidence N·H = 1, so the GGX denominator is a² and D = 1/(pi a²), a large spike for a smooth surface. As the incident angle grows, N·H falls, D drops, and N·L shrinks the specular lobe further. With F0 = 0.04 the Fresnel term rises toward one at grazing angles, which is why dielectric edges look brighter.",
    },
    id: "cook-torrance-brdf",
    name: "Cook-Torrance BRDF",
    category: "computer-graphics",
    complexity: { time: "O(S)", space: "O(S)" },
    defaultInput: { roughness: 0.5, f0: 0.04, metallic: 0, albedo: 0.8, samples: 18 },
    visualType: "array",
    run,
    pseudocode: [
        "read roughness, F0, metallic, albedo, and the light and view angles; for each incident angle theta from 0 to 89 degrees;   build the light vector l and the fixed view vector v;   h <- normalize(l + v); compute N·L, N·V, N·H, V·H;   D <- GGX normal distribution from N·H and alpha = roughness²;   G <- Smith geometry term from N·L and N·V;   F <- Schlick Fresnel from V·H and F0",
        "  specular <- D · G · F / (4 · N·L · N·V)",
        "  diffuse <- (1 - F) · (1 - metallic) · albedo / pi",
        "  store brdf(theta) <- specular + diffuse",
        "done: report the peak and the reflectance curve",
    ],
};

export default module;
