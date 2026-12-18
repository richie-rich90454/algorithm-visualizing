/**
 * butterworth-filter-design.ts - Butterworth low-pass order and pole design.
 *
 * A Butterworth low-pass has the squared magnitude |H(jw)|^2 = 1 / (1 + (w/wc)^(2N)).
 * It is maximally flat at zero and drops monotonically. Given a passband edge
 * wp with ripple Ap dB and a stopband edge ws with attenuation As dB, the
 * smallest admissible order is
 *   N = ceil( ln(K) / ln(ws/wp) ),  K = sqrt(10^(As/10)-1) / sqrt(10^(Ap/10)-1),
 * and the cutoff that places exactly Ap dB at wp is wc = wp / epsilon^(1/N)
 * with epsilon = sqrt(10^(Ap/10)-1). The N poles sit on a half-circle of
 * radius wc in the left half-plane at angles pi/2 + (2k+1)pi/(2N).
 *
 *   Time:  O(N) for the poles and samples
 *   Space: O(N) for the pole list
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function format(value: number): string {
    if (!Number.isFinite(value)) return String(value);
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e4 || magnitude < 1e-3) return value.toExponential(3);
    return value.toFixed(4);
}

function cells(entries: Array<[string, number]>, active: string): VisualEntity[] {
    return entries.map(([label, value], index) => ({
        id: `cell-${label}`,
        type: "cell" as const,
        label: `${label}=${format(value)}`,
        value,
        state: (label === active ? "comparing" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { wp?: number; ws?: number; ap?: number; as?: number } | null) ?? {};
    const wp = typeof task.wp === "number" && task.wp > 0 ? task.wp : 1;
    const ws = typeof task.ws === "number" && task.ws > wp ? task.ws : wp * 2;
    const ap = typeof task.ap === "number" && task.ap > 0 ? Math.min(task.ap, 40) : 1;
    const as =
        typeof task.as === "number" && task.as > ap ? Math.min(task.as, 200) : Math.max(20, ap + 1);

    let step = 0;
    const frame = (
        active: string,
        entries: Array<[string, number]>,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(entries, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { wp, ws, ap, as, ...extra },
    });

    yield frame(
        "wp",
        [
            ["wp", wp],
            ["ws", ws],
            ["Ap", ap],
            ["As", as],
        ],
        `Design a low-pass filter: passband to ${format(wp)} rad/s at ${ap} dB, stopband from ${format(ws)} rad/s at ${as} dB.`,
        0,
    );

    const epsilon = Math.sqrt(Math.pow(10, ap / 10) - 1);
    yield frame(
        "eps",
        [
            ["eps", epsilon],
            ["wp", wp],
            ["ws", ws],
        ],
        `Passband ripple factor epsilon = sqrt(10^(${ap}/10) - 1) = ${format(epsilon)}.`,
        1,
        { epsilon },
    );

    const k = Math.sqrt(Math.pow(10, as / 10) - 1) / epsilon;
    yield frame(
        "K",
        [
            ["K", k],
            ["eps", epsilon],
        ],
        `Selectivity ratio K = sqrt(10^(${as}/10) - 1)/epsilon = ${format(k)}.`,
        2,
        { epsilon, K: k },
    );

    const rawOrder = Math.ceil(Math.log(k) / Math.log(ws / wp));
    const order = Math.max(1, Math.min(40, Number.isFinite(rawOrder) ? rawOrder : 40));
    yield frame(
        "N",
        [
            ["N", order],
            ["K", k],
            ["ws/wp", ws / wp],
        ],
        `Order N = ceil(ln(K)/ln(ws/wp)) = ceil(${format(Math.log(k) / Math.log(ws / wp))}) = ${order}${rawOrder > 40 ? " (capped at 40)" : ""}.`,
        3,
        { epsilon, K: k, N: order },
    );

    const omegaC = wp / Math.pow(epsilon, 1 / order);
    yield frame(
        "wc",
        [
            ["wc", omegaC],
            ["N", order],
            ["eps", epsilon],
        ],
        `Cutoff wc = wp/epsilon^(1/N) = ${format(omegaC)}, so the passband edge lands exactly at ${ap} dB.`,
        4,
        { epsilon, N: order, omegaC },
    );

    const poles: Array<[number, number]> = [];
    for (let index = 0; index < order; index += 1) {
        const angle = Math.PI / 2 + ((2 * index + 1) * Math.PI) / (2 * order);
        const real = omegaC * Math.cos(angle);
        const imaginary = omegaC * Math.sin(angle);
        poles.push([real, imaginary]);
        yield frame(
            "re",
            [
                ["k", index],
                ["angle", angle],
                ["re", real],
                ["im", imaginary],
            ],
            `Pole ${index}: angle ${format(angle)} rad, s = ${format(real)} ${imaginary >= 0 ? "+" : "-"} ${format(Math.abs(imaginary))}i.`,
            5,
            { epsilon, N: order, omegaC, poleReal: real, poleImag: imaginary },
        );
    }

    const magnitude = (w: number): number => 1 / Math.sqrt(1 + Math.pow(w / omegaC, 2 * order));
    const frequencies = [0, 0.5 * omegaC, wp, omegaC, ws, 2 * omegaC];
    const magnitudes: number[] = [];
    for (const w of frequencies) {
        const mag = magnitude(w);
        magnitudes.push(mag);
        const db = mag > 0 ? 20 * Math.log10(mag) : Number.NEGATIVE_INFINITY;
        yield frame(
            "H",
            [
                ["w", w],
                ["H", mag],
                ["dB", Number.isFinite(db) ? db : -999],
            ],
            `At w = ${format(w)}: |H| = ${format(mag)}, gain ${Number.isFinite(db) ? format(db) : "-inf"} dB.`,
            6,
            { epsilon, N: order, omegaC, w, magnitude: mag },
        );
    }

    yield frame(
        "N",
        [
            ["N", order],
            ["wc", omegaC],
            ["poles", order],
        ],
        `Done: order ${order}, cutoff ${format(omegaC)}, ${order} left-half-plane poles, and ${frequencies.length} sampled gains.`,
        7,
        {
            epsilon,
            K: k,
            N: order,
            omegaC,
            poles: poles as unknown as MetaValue,
            frequencies,
            magnitudes,
        },
    );
}

const module: AlgorithmModule = {
    id: "butterworth-filter-design",
    name: "Butterworth Filter Design",
    category: "math",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { wp: 1, ws: 2, ap: 1, as: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "read passband edge wp, stopband edge ws, ripple Ap dB, attenuation As dB",
        "epsilon <- sqrt(10^(Ap/10) - 1)",
        "K <- sqrt(10^(As/10) - 1) / epsilon",
        "N <- ceil(ln(K) / ln(ws/wp))",
        "omegaC <- wp / epsilon^(1/N)",
        "for k <- 0 to N-1: angle <- pi/2 + (2k+1)*pi/(2N); pole <- omegaC*(cos(angle) + i*sin(angle))",
        "for each test w: |H| <- 1 / sqrt(1 + (w/omegaC)^(2N))",
        "return N, omegaC, the left-half-plane poles, and the sampled response",
    ],
    education: {
        intuition:
            "The Butterworth response is the flattest possible low-pass magnitude that is still monotone: its first 2N-1 derivatives vanish at zero frequency. Increasing the order sharpens the transition from passband to stopband without introducing ripple. The poles are evenly spaced on a half-circle, which is why the design reduces to simple trigonometry once the order is known.",
        invariants: [
            "The magnitude is strictly decreasing in w for every order N >= 1.",
            "At the cutoff, |H(j omegaC)| = 1/sqrt(2) regardless of order or edge frequencies.",
            "Every pole has negative real part and modulus omegaC, so the analog filter is stable.",
            "The chosen N is the smallest order whose stopband attenuation meets the specification.",
        ],
        correctness:
            "The order formula comes from requiring (ws/wc)^(2N) >= 10^(As/10)-1 while keeping (wp/wc)^(2N) = 10^(Ap/10)-1. Solving the two inequalities for N and taking the ceiling gives the minimal order. With wc fixed by the passband equation, the passband edge sits exactly at Ap dB and the stopband edge is at least As dB down. The poles at those angles produce the polynomial whose magnitude squared is 1/(1+(w/wc)^(2N)).",
        complexityRationale:
            "Computing the order and cutoff is constant work, and the loop emits one frame per pole plus a fixed number of frequency samples. Time and space therefore grow linearly with the order N.",
        uses: [
            "Anti-aliasing filters before analog-to-digital conversion",
            "Audio and sensor smoothing where ripple is undesirable",
            "Prototype for digital IIR filters after a bilinear transform",
            "Baseline magnitude response in signal-processing courses",
        ],
        references: [
            "Butterworth, On the Theory of Filter Amplifiers, 1930",
            "Oppenheim and Schafer, Discrete-Time Signal Processing",
            "Williams and Taylors, Electronic Filter Design Handbook",
        ],
        workedExample:
            "With wp = 1, ws = 2, Ap = 1 dB and As = 20 dB, epsilon = 0.5088 and K = 19.55, so N = ceil(4.29) = 5. The cutoff becomes 1.1447 rad/s, the five poles lie on a half-circle of that radius, and the gain is -3.01 dB exactly at 1.1447 rad/s.",
    },
};

export default module;
