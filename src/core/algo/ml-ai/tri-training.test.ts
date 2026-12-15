/** tri-training.test.ts - Independent tri-training oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./tri-training";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    points: Point[];
    labels: number[];
    unlabeled: number[];
    rounds: number;
    seed: number;
}

function rng(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function nearest(set: number[], labels: Map<number, number>, points: Point[], index: number): number {
    let best = -1;
    let bestDistance = Infinity;
    for (const member of set) {
        const distance = (points[member]![0] - points[index]![0]) ** 2 + (points[member]![1] - points[index]![1]) ** 2;
        if (distance < bestDistance) {
            bestDistance = distance;
            best = member;
        }
    }
    return best < 0 ? 0 : labels.get(best) ?? 0;
}

/** Independent tri-training returning the final sets and pseudo-labeled points. */
function oracle(input: Input): { sets: number[][]; pseudo: number[] } {
    const random = rng(input.seed);
    const labeled = input.points.map((_p, i) => i).filter((i) => (input.labels[i] ?? -1) >= 0);
    const sets: number[][] = [];
    const maps: Array<Map<number, number>> = [];
    for (let model = 0; model < 3; model += 1) {
        const set: number[] = [];
        const map = new Map<number, number>();
        for (let draw = 0; draw < labeled.length; draw += 1) {
            const picked = labeled[Math.floor(random() * labeled.length) % labeled.length]!;
            set.push(picked);
            map.set(picked, input.labels[picked] ?? 0);
        }
        sets.push(set);
        maps.push(map);
    }
    const pseudo = new Set<number>();
    for (let round = 0; round < input.rounds; round += 1) {
        for (const index of input.unlabeled) {
            const predictions = sets.map((set, model) => nearest(set, maps[model]!, input.points, index));
            for (let model = 0; model < 3; model += 1) {
                const others = [0, 1, 2].filter((candidate) => candidate !== model);
                if (predictions[others[0]!] !== predictions[others[1]!]) {
                    continue;
                }
                if (sets[model]!.includes(index) || maps[model]!.has(index)) {
                    continue;
                }
                sets[model]!.push(index);
                maps[model]!.set(index, predictions[others[0]!]!);
                pseudo.add(index);
            }
        }
    }
    return { sets, pseudo: [...pseudo].sort((a, b) => a - b) };
}

function checkFrames(frames: VisualFrame[], pointCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(pointCount);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("TriTraining", () => {
    it("matches an independent tri-training oracle", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { points: [[0, 0], [0, 1], [10, 10], [10, 11], [0.1, 0.1], [9.9, 10.1], [5, 5]], labels: [0, 1, 0, 1, -1, -1, -1], unlabeled: [4, 5, 6], rounds: 4, seed: 3 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.points.length);
            const finalMeta = frames[frames.length - 1]!.meta;
            const expected = oracle(input);
            expect(finalMeta["sets"]).toEqual(expected.sets);
            expect(finalMeta["pseudo"]).toEqual(expected.pseudo);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["sets"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["sets"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
