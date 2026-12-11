/**
 * gittins-index.test.ts - Independent stopping-set enumeration oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gittins-index";

interface Arm {
    name: string;
    rewards: number[];
    transitions: number[][];
}

function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    if (n === 0) {
        return [];
    }
    const rows = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(rows[row]![col] ?? 0) > Math.abs(rows[pivot]![col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(rows[pivot]![col] ?? 0) < 1e-12) {
            return null;
        }
        [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
        const divisor = rows[col]![col] ?? 1;
        for (let c = col; c <= n; c += 1) {
            rows[col]![c] = (rows[col]![c] ?? 0) / divisor;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = rows[row]![col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let c = col; c <= n; c += 1) {
                rows[row]![c] = (rows[row]![c] ?? 0) - factor * (rows[col]![c] ?? 0);
            }
        }
    }
    return rows.map((row) => row[n] ?? 0);
}

/** Enumerate every deterministic stopping set and solve the hitting equations. */
function oracleIndices(arm: Arm): number[] {
    const n = arm.rewards.length;
    const best = new Array<number>(n).fill(Number.NEGATIVE_INFINITY);
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const inS = (index: number): boolean => (mask & (1 << index)) !== 0;
        const transient: number[] = [];
        for (let index = 0; index < n; index += 1) {
            if (!inS(index)) {
                transient.push(index);
            }
        }
        const reward = new Array<number>(n).fill(0);
        const time = new Array<number>(n).fill(0);
        for (let index = 0; index < n; index += 1) {
            if (inS(index)) {
                reward[index] = arm.rewards[index] ?? 0;
                time[index] = 1;
            }
        }
        if (transient.length > 0) {
            const matrix = transient.map((s, i) =>
                transient.map((t, j) => (i === j ? 1 : 0) - (arm.transitions[s]?.[t] ?? 0)),
            );
            const rewardRhs = transient.map(
                (s) =>
                    (arm.rewards[s] ?? 0) +
                    arm.rewards.reduce(
                        (acc, value, t) => acc + (inS(t) ? (arm.transitions[s]?.[t] ?? 0) * value : 0),
                        0,
                    ),
            );
            const timeRhs = transient.map(
                (s) =>
                    1 +
                    arm.rewards.reduce(
                        (acc, _value, t) => acc + (inS(t) ? (arm.transitions[s]?.[t] ?? 0) : 0),
                        0,
                    ),
            );
            const solvedReward = solveLinear(matrix, rewardRhs);
            const solvedTime = solveLinear(matrix, timeRhs);
            if (!solvedReward || !solvedTime) {
                continue;
            }
            transient.forEach((s, i) => {
                reward[s] = solvedReward[i] ?? 0;
                time[s] = solvedTime[i] ?? 0;
            });
        }
        for (let s = 0; s < n; s += 1) {
            if ((time[s] ?? 0) > 1e-12) {
                best[s] = Math.max(best[s] ?? Number.NEGATIVE_INFINITY, (reward[s] ?? 0) / (time[s] ?? 1));
            }
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("Gittins Index", () => {
    it("is at least every hitting-time ratio and at most the largest reward", () => {
        const input = mod.defaultInput as { arms: Arm[] };
        const frames = [...mod.run(input)];
        const indices = frames[frames.length - 1]?.meta["indices"] as Array<Array<number | null>>;
        input.arms.forEach((arm, armIndex) => {
            const lowerBounds = oracleIndices(arm);
            const maxReward = Math.max(...arm.rewards);
            lowerBounds.forEach((value, state) => {
                const index = Number(indices[armIndex]?.[state]);
                expect(index).toBeGreaterThanOrEqual(value - 1e-4);
                expect(index).toBeLessThanOrEqual(maxReward + 1e-4);
            });
        });
    });

    it("matches known indices on deterministic arms", () => {
        const input = {
            arms: [
                {
                    name: "Alternating",
                    rewards: [1, 0],
                    transitions: [
                        [0, 1],
                        [1, 0],
                    ],
                },
                {
                    name: "Absorbing",
                    rewards: [0.9, 0.2],
                    transitions: [
                        [1, 0],
                        [0, 1],
                    ],
                },
            ],
        };
        const frames = [...mod.run(input)];
        const indices = frames[frames.length - 1]?.meta["indices"] as Array<Array<number | null>>;
        // Alternating: stopping at the reward-1 state is best (1), while the
        // reward-0 state can only wait half a step on average (0.5).
        expect(indices[0]?.[0]).toBeCloseTo(1, 4);
        expect(indices[0]?.[1]).toBeCloseTo(0.5, 4);
        // Absorbing states: stopping now is always optimal.
        expect(indices[1]?.[0]).toBeCloseTo(0.9, 4);
        expect(indices[1]?.[1]).toBeCloseTo(0.2, 4);
    });

    it("approaches the stationary reward rate on an i.i.d. arm", () => {
        const input = {
            arms: [
                {
                    name: "IID",
                    rewards: [1, 0.5],
                    transitions: [
                        [0.5, 0.5],
                        [0.5, 0.5],
                    ],
                },
            ],
        };
        const frames = [...mod.run(input)];
        const indices = frames[frames.length - 1]?.meta["indices"] as Array<Array<number | null>>;
        // From the 0.5 state, long horizons average 0.75 per play.
        expect(indices[0]?.[1]).toBeCloseTo(0.75, 2);
    });

    it("returns a flat reward as the index when every state pays the same", () => {
        const input = {
            arms: [
                {
                    name: "Flat",
                    rewards: [0.5, 0.5],
                    transitions: [
                        [0.5, 0.5],
                        [0.5, 0.5],
                    ],
                },
            ],
        };
        const frames = [...mod.run(input)];
        const indices = frames[frames.length - 1]?.meta["indices"] as Array<Array<number | null>>;
        expect(indices[0]?.[0]).toBeCloseTo(0.5, 6);
        expect(indices[0]?.[1]).toBeCloseTo(0.5, 6);
    });

    it("emits well-formed deterministic frames", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(3000);
    });
});
