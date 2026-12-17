/**
 * oren-nayar.ts - Oren-Nayar Rough Diffuse Reflectance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lambert's law assumes a perfectly smooth diffuse surface, but real matte
 * materials like clay or fabric are made of tiny facets that shadow and mask
 * one another. Oren and Nayar model the surface as a collection of V-shaped
 * microfacets with a Gaussian slope distribution of width sigma. For a light
 * direction at polar angle theta_i and a view direction at theta_r with azimuth
 * difference delta_phi, the outgoing radiance is
 *
 *   A   = 1 - 0.5 * sigma^2 / (sigma^2 + 0.33)
 *   B   = 0.45 * sigma^2 / (sigma^2 + 0.09)
 *   alpha = max(theta_i, theta_r),  beta = min(theta_i, theta_r)
 *   L   = (rho / pi) * cos(theta_i)
 *         * (A + B * sin(alpha) * tan(beta) * max(0, cos(delta_phi)))
 *
 * At sigma = 0 the coefficients collapse to A = 1 and B = 0, recovering
 * Lambert's cosine law exactly. As roughness grows, the B term tilts energy
 * toward grazing views and the surface looks flatter and brighter near the
 * silhouette.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples) for the sampled view angles
 *   Space: O(samples) for the reflectance curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sampled view angle; its height is the reflected radiance.
 *   - The angle being evaluated is YELLOW (comparing).
 *   - Finished angles are GREEN (sorted); pending angles stay GRAY (idle).
 *   - meta carries A, B, the light direction, and the whole curve.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A is nonincreasing in sigma and lies in [0.5, 1].
 *   - B is nondecreasing in sigma and lies in [0, 0.45).
 *   - At sigma = 0 the curve equals the Lambert curve exactly.
 *   - L is nonnegative because every factor is clamped to its valid range.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    roughness: number;
    albedo: number;
    lightTheta: number;
    lightPhi: number;
    samples: number;
}

const DEFAULTS: Task = {
    roughness: 0.5,
    albedo: 0.8,
    lightTheta: 45,
    lightPhi: 30,
    samples: 9,
};

const MAX_VIEW_DEGREES = 80;

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value) ? clamp(value, low, high) : fallback;
    return {
        roughness: number(task.roughness, DEFAULTS.roughness, 0, 1),
        albedo: number(task.albedo, DEFAULTS.albedo, 0, 1),
        lightTheta: number(task.lightTheta, DEFAULTS.lightTheta, 0, 89),
        lightPhi: number(task.lightPhi, DEFAULTS.lightPhi, -90, 90),
        samples: Math.round(number(task.samples, DEFAULTS.samples, 3, 17)),
    };
}

function makeBars(viewAngles: number[], values: number[], current: number): VisualEntity[] {
    return viewAngles.map((angle, index) => {
        const value = values[index];
        const known = value !== undefined && Number.isFinite(value);
        let state: EntityState = "idle";
        if (index === current) state = "comparing";
        else if (known) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: `${angle.toFixed(0)}°`,
            value: known ? value : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: known ? Math.abs(value) : 0,
            metadata: { index, viewDegrees: angle, radiance: known ? value : 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { roughness, albedo, lightTheta, lightPhi, samples } = normalize(input);
    const sigma2 = roughness * roughness;
    const A = 1 - (0.5 * sigma2) / (sigma2 + 0.33);
    const B = (0.45 * sigma2) / (sigma2 + 0.09);
    const thetaI = toRadians(lightTheta);
    const deltaPhi = toRadians(lightPhi);
    const cosPhi = Math.max(0, Math.cos(deltaPhi));
    const cosLight = Math.cos(thetaI);
    const lambert = (albedo / Math.PI) * cosLight;
    const viewAngles = Array.from({ length: samples }, (_, index) =>
        samples === 1 ? 0 : (index * MAX_VIEW_DEGREES) / (samples - 1),
    );
    const values: number[] = new Array<number>(samples).fill(Number.NaN);
    let current = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(viewAngles, values, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            roughness,
            sigma2: Number(sigma2.toFixed(9)),
            A: Number(A.toFixed(9)),
            B: Number(B.toFixed(9)),
            lightTheta,
            lightPhi,
            lambert: Number(lambert.toFixed(9)),
            viewAngles: viewAngles.map((angle) => Number(angle.toFixed(4))),
            values: values.map((value) =>
                Number.isFinite(value) ? Number(value.toFixed(9)) : null,
            ),
            ...extra,
        },
    });

    yield frame(
        `Read roughness ${roughness}, albedo ${albedo}, light at ${lightTheta}° / ${lightPhi}°, ${samples} view samples.`,
        0,
    );
    yield frame(
        `Square the roughness: sigma^2 = ${roughness} · ${roughness} = ${sigma2.toFixed(6)}.`,
        1,
    );
    yield frame(
        `A = 1 - 0.5 · ${sigma2.toFixed(6)} / (${sigma2.toFixed(6)} + 0.33) = ${A.toFixed(6)}.`,
        2,
    );
    yield frame(
        `B = 0.45 · ${sigma2.toFixed(6)} / (${sigma2.toFixed(6)} + 0.09) = ${B.toFixed(6)}.`,
        3,
    );

    for (let index = 0; index < samples; index += 1) {
        current = index;
        const thetaR = toRadians(viewAngles[index] as number);
        yield frame(
            `Sample ${index}: view angle ${(viewAngles[index] as number).toFixed(2)}°.`,
            4,
            {
                index,
                thetaR: Number(thetaR.toFixed(9)),
            },
        );

        const alpha = Math.max(thetaI, thetaR);
        const beta = Math.min(thetaI, thetaR);
        yield frame(
            `alpha = max(${lightTheta}°, ${(viewAngles[index] as number).toFixed(2)}°), beta = min(...) → sin alpha = ${Math.sin(alpha).toFixed(6)}, tan beta = ${Math.tan(beta).toFixed(6)}.`,
            5,
            { index, alpha: Number(alpha.toFixed(9)), beta: Number(beta.toFixed(9)) },
        );

        const roughTerm = A + B * Math.sin(alpha) * Math.tan(beta) * cosPhi;
        const radiance = Math.max(0, lambert * roughTerm);
        values[index] = radiance;
        yield frame(
            `L = (${albedo}/pi) · cos ${lightTheta}° · (${A.toFixed(6)} + ${B.toFixed(6)} · sin alpha · tan beta · ${cosPhi.toFixed(6)}) = ${radiance.toFixed(6)}.`,
            6,
            {
                index,
                roughTerm: Number(roughTerm.toFixed(9)),
                radiance: Number(radiance.toFixed(9)),
            },
        );

        yield frame(
            `Store L(${(viewAngles[index] as number).toFixed(2)}°) = ${radiance.toFixed(6)}; Lambert would give ${lambert.toFixed(6)}.`,
            7,
            { index, deltaFromLambert: Number((radiance - lambert).toFixed(9)) },
        );
    }

    current = -1;
    yield frame(`Done: the rough diffuse curve over ${samples} view angle(s) is complete.`, 8, {
        peak: Number(Math.max(...values).toFixed(9)),
    });
}

const module: AlgorithmModule = {
    id: "oren-nayar",
    name: "Oren-Nayar Rough Diffuse BRDF",
    category: "computer-graphics",
    complexity: { time: "O(samples)", space: "O(samples)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "read roughness sigma, albedo rho, the light direction, and the sample count",
        "sigma2 <- sigma · sigma",
        "A <- 1 - 0.5 · sigma2 / (sigma2 + 0.33)",
        "B <- 0.45 · sigma2 / (sigma2 + 0.09)",
        "for each sampled view angle theta_r",
        "  alpha <- max(theta_i, theta_r); beta <- min(theta_i, theta_r)",
        "  L <- (rho / pi) · cos theta_i · (A + B · sin alpha · tan beta · max(0, cos delta_phi))",
        "  store L and compare it with the Lambert value (rho / pi) · cos theta_i",
        "done: return the reflectance curve over the view angles",
    ],
    education: {
        intuition:
            "A matte surface is not a mirror, but it is not a perfect cosine emitter either. At grazing angles the microscopic bumps hide part of the incoming light from the viewer, and the facets that do face the light appear foreshortened. Oren and Nayar capture both effects with a single roughness parameter, so the same formula slides smoothly from chalk-smooth Lambert to a velvety, almost flat look.",
        invariants: [
            "The coefficient A stays in [0.5, 1] and decreases as roughness grows.",
            "The coefficient B stays in [0, 0.45) and increases as roughness grows.",
            "Every radiance value is nonnegative.",
            "With roughness zero the curve equals the Lambert curve at every angle.",
        ],
        correctness:
            "The derivation averages the cosine foreshortening and the shadowing-masking term over a Gaussian distribution of facet slopes, then approximates the result by a first-order expansion. Keeping the constant part gives A and the angular part gives B. At sigma = 0 the slope distribution is a spike at zero, so no masking occurs and only the cosine term survives, which is Lambert's law. Every factor is evaluated on its valid domain: alpha and beta lie in [0, 90°), the azimuth cosine is clamped, and the product is clamped at zero, so the sampled curve is well defined.",
        complexityRationale:
            "Each view sample evaluates a fixed number of trigonometric operations, so the run is linear in the number of samples. The curve stores one number per sample, and the frames replay that same array.",
        uses: [
            "Rendering matte materials such as clay, paper, and fabric",
            "Physically based shading where Lambert looks too flat at the silhouette",
            "Teaching the microfacet origin of diffuse roughness",
            "Comparing analytic BRDFs against measured reflectance",
        ],
        references: [
            "M. Oren and S. K. Nayar, 'Generalization of Lambert's Reflectance Model', SIGGRAPH 1994",
            "Akenine-Möller, Haines, Hoffman, Real-Time Rendering, 4th edition, Chapter 9",
            "P. Shirley, 'Physically Based Shading' course notes, SIGGRAPH",
        ],
        workedExample:
            "Take roughness 0.5, albedo 0.8, light at 45°, and azimuth difference 30°. Then sigma^2 = 0.25, A = 1 - 0.125/0.58 ≈ 0.7845, and B = 0.1125/0.34 ≈ 0.3309. At a view angle of 45° the alpha and beta are both 45°, so sin alpha · tan beta = 1 / sqrt(2) ≈ 0.7071. With cos 30° ≈ 0.8660 the bracket is 0.7845 + 0.3309 · 0.7071 · 0.8660 ≈ 0.9871. Multiplying by (0.8/pi) · cos 45° ≈ 0.1801 gives about 0.1778, close to the Lambert value 0.1801.",
    },
};

export default module;
