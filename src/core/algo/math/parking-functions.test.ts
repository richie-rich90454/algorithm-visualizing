/** Parking-function count checked against a car-parking simulation. */
import { describe, expect, it } from "vitest";
import mod from "./parking-functions";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle: simulate the cars parking on a line of n spaces. */
function parksBySimulation(sequence: number[]): boolean {
    const n = sequence.length;
    const occupied = new Array<boolean>(n).fill(false);
    for (const preference of sequence) {
        let spot = preference - 1;
        while (spot < n && occupied[spot]) spot += 1;
        if (spot === n) return false;
        occupied[spot] = true;
    }
    return true;
}

function bruteForceCount(n: number): number {
    let count = 0;
    const total = n ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        const sequence = new Array<number>(n);
        for (let j = n - 1; j >= 0; j -= 1) {
            sequence[j] = (rest % n) + 1;
            rest = Math.floor(rest / n);
        }
        if (parksBySimulation(sequence)) count += 1;
    }
    return count;
}

describe("Parking Functions", () => {
    for (const n of [1, 2, 3]) {
        it(`counts the parking functions for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n === 3);
            const final = frames[frames.length - 1];
            expect(final?.meta.count).toBe(bruteForceCount(n));
            expect(final?.meta.count).toBe((n + 1) ** (n - 1));
        });
    }

    it("agrees with the simulation on every sequence for n = 3", () => {
        const frames = [...mod.run({ n: 3 })];
        const seen = new Map<string, boolean>();
        for (const frame of frames) {
            const sequence = frame.meta.sequence as number[];
            if (sequence.length !== 3) continue;
            seen.set(sequence.join(","), frame.meta.isParkingFunction as boolean);
        }
        expect(seen.size).toBe(27);
        for (const [key, accepted] of seen) {
            const sequence = key.split(",").map(Number);
            expect(accepted).toBe(parksBySimulation(sequence));
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
