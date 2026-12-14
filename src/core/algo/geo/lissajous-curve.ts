/**
 * lissajous-curve.ts - Lissajous figures from two harmonic signals.
 *
 * One oscillator drives each coordinate:
 *
 *   x(t) = A sin(a t + δ)
 *   y(t) = A sin(b t)
 *
 * When the frequencies a and b are integers the curve closes after one period
 * of 2π and traces a knot whose shape depends on the ratio a : b and the phase
 * δ. A phase of π/2 gives the familiar symmetric bow-tie families.
 *
 * Time O(steps), space O(steps).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = { freqX?: number; freqY?: number; amplitude?: number; phase?: number; steps?: number };

const SCALE = 50;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const freqX = Math.max(1, Math.min(8, Math.floor(task.freqX ?? 3)));
    const freqY = Math.max(1, Math.min(8, Math.floor(task.freqY ?? 2)));
    const amplitude = Math.max(0.1, Math.min(5, task.amplitude ?? 1));
    const phase = Number.isFinite(task.phase) ? Number(task.phase) : Math.PI / 2;
    const steps = Math.max(8, Math.min(240, Math.floor(task.steps ?? 72)));

    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const placed: number[] = [];
    let step = 0;

    const snapshot = (description: string, line: number, meta: Record<string, number | number[]>): VisualFrame => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(`Lissajous with frequencies ${freqX}:${freqY}, amplitude ${amplitude}, phase ${phase.toFixed(3)}.`, 0, {
        freqX,
        freqY,
        amplitude,
        phase,
    });
    step += 1;
    yield snapshot(`Sweep t from 0 to 2π in ${steps} samples.`, 1, { freqX, freqY, steps });
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        const t = (2 * Math.PI * i) / steps;
        const x = amplitude * Math.sin(freqX * t + phase);
        const y = amplitude * Math.sin(freqY * t);

        entities.push({
            id: `p-${i}`,
            type: "node",
            label: String(i),
            value: [x, y],
            state: i === steps - 1 ? "active" : "sorted",
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { index: i, t, x, y },
        });
        if (i > 0) {
            edges.push({
                id: `e-${i}`,
                sourceId: `p-${i - 1}`,
                targetId: `p-${i}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
        placed.push(x, y);

        yield snapshot(`t = ${t.toFixed(3)}: point (${x.toFixed(3)}, ${y.toFixed(3)}).`, 4, {
            t,
            x,
            y,
            points: placed.slice(),
        });
        step += 1;

        if (i === 1) {
            yield snapshot(`x = A sin(a t + δ) = ${x.toFixed(3)}.`, 2, { t, x, points: placed.slice() });
            step += 1;
        }
        if (i === 2) {
            yield snapshot(`y = A sin(b t) = ${y.toFixed(3)}.`, 3, { t, y, points: placed.slice() });
            step += 1;
        }
    }

    edges.push({
        id: "e-close",
        sourceId: `p-${steps - 1}`,
        targetId: "p-0",
        label: "",
        state: "path",
        directed: false,
    });

    yield snapshot(
        `Closed Lissajous figure for the integer ratio ${freqX}:${freqY}.`,
        5,
        { freqX, freqY, amplitude, phase, points: placed.slice() },
    );
}

const module: AlgorithmModule = {
    id: "lissajous-curve",
    name: "Lissajous Curve",
    category: "geometry",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { freqX: 3, freqY: 2, amplitude: 1, phase: Math.PI / 2, steps: 72 },
    visualType: "point",
    run,
    pseudocode: [
        "choose frequencies a, b, phase δ, and amplitude A",
        "for each parameter t from 0 to 2π",
        "  x ← A sin(a t + δ)",
        "  y ← A sin(b t)",
        "  append (x, y) and connect it to the previous point",
        "done: the curve closes when a and b are integers",
    ],
    education: {
        intuition:
            "Picture two tuning forks, one vibrating horizontally and one vertically. A point that follows the horizontal signal while its height follows the vertical signal draws a closed knot. The ratio of frequencies decides how many lobes appear, and the phase shifts the pattern.",
        invariants: [
            "Every point lies in the square [-A, A] × [-A, A].",
            "The x-coordinate repeats with period 2π/a and the y-coordinate with period 2π/b.",
            "For integer a and b the curve returns to its start after t = 2π.",
        ],
        correctness:
            "The parametric equations define the curve directly, so each sample is exact up to floating-point rounding. When a and b are integers, replacing t by t + 2π adds integer multiples of 2π to both phases, leaving both sines unchanged; hence the curve is closed. Boundedness follows from |sin| ≤ 1 applied to each coordinate.",
        complexityRationale:
            "Each of the steps samples evaluates two sines and appends one node and edge, so time and space are both O(steps).",
        uses: [
            "Oscilloscope phase and frequency comparison",
            "Harmonograph drawings and generative art",
            "Visualizing coupled oscillators and audio waveforms",
        ],
        references: [
            "Lissajous, Mémoire sur l'étude optique des mouvements vibratoires, 1857",
            "Weisstein, Lissajous Curve, MathWorld",
        ],
        workedExample:
            "With a = 3, b = 2, δ = π/2 and A = 1, at t = 0 the point is (sin(π/2), sin 0) = (1, 0), and at t = π/2 it is (sin(2π), sin π) = (0, 0). The 3:2 ratio produces three horizontal crossings for every two vertical ones.",
    },
};

export default module;
