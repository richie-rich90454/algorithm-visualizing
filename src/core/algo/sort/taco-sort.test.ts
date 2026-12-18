/**
 * taco-sort.test.ts - Independent replay oracle, frame shape, termination,
 * and determinism for Taco Sort.
 */
import { describe, expect, it } from "vitest";
import mod from "./taco-sort";

function framesFor(input: unknown) {
    return [...mod.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0 || 1;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function sorted(arr: number[]): boolean {
    return arr.every((v, i) => i === 0 || (arr[i - 1] as number) <= v);
}

/** Independent replay of the algorithm's random choices. */
function simulate(
    values: number[],
    seed: number,
    maxMutations: number,
    maxDelta: number,
): number[] {
    const a = [...values];
    const random = lcg(seed);
    let mutations = 0;
    while (mutations < maxMutations && !sorted(a) && a.length > 0) {
        const index = Math.floor(random() * a.length);
        const magnitude = 1 + Math.floor(random() * maxDelta);
        const delta = random() < 0.5 ? -magnitude : magnitude;
        a[index] = (a[index] as number) + delta;
        mutations += 1;
    }
    return a;
}

function valuesOf(frames: ReturnType<typeof framesFor>) {
    return (frames.at(-1)?.entities ?? []).map((entity) => entity.value as number);
}

function checkFrameShape(frames: ReturnType<typeof framesFor>, n: number) {
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities).toHaveLength(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
    });
}

describe("Taco Sort", () => {
    it("replays exactly the same mutations as an independent simulation", () => {
        const rand = lcg(98765);
        const cases: Array<{
            values: number[];
            seed: number;
            maxMutations: number;
            maxDelta: number;
        }> = [
            { values: [2, 1, 4, 3, 5], seed: 12345, maxMutations: 40, maxDelta: 2 },
            { values: [3, 1, 2], seed: 7, maxMutations: 25, maxDelta: 1 },
            { values: [5, 4, 3, 2, 1], seed: 99, maxMutations: 60, maxDelta: 3 },
            { values: [1, 2, 3], seed: 5, maxMutations: 10, maxDelta: 2 },
            { values: [], seed: 3, maxMutations: 10, maxDelta: 2 },
        ];
        for (let trial = 0; trial < 15; trial += 1) {
            const length = rand() % 6;
            cases.push({
                values: Array.from({ length }, () => rand() % 9),
                seed: rand() % 1000,
                maxMutations: 20 + (rand() % 30),
                maxDelta: 1 + (rand() % 3),
            });
        }
        for (const task of cases) {
            const frames = framesFor(task);
            checkFrameShape(frames, task.values.length);
            expect(valuesOf(frames)).toEqual(
                simulate(task.values, task.seed, task.maxMutations, task.maxDelta),
            );
        }
    });

    it("changes exactly one position per mutation and respects maxDelta", () => {
        const frames = framesFor(mod.defaultInput);
        for (let i = 1; i < frames.length; i += 1) {
            const frame = frames[i];
            const previous = frames[i - 1];
            if (!frame || !previous) continue;
            if (frame.codeLineNumber !== 2) continue;
            const changed = frame.entities
                .map((entity, index) => [
                    entity.value as number,
                    (previous.entities[index]?.value ?? 0) as number,
                ])
                .filter(([now, before]) => now !== before);
            expect(changed).toHaveLength(1);
            const [now, before] = changed[0] as [number, number];
            expect(Math.abs(now - before)).toBeGreaterThanOrEqual(1);
            expect(Math.abs(now - before)).toBeLessThanOrEqual(2);
        }
    });

    it("emits well-formed frames, terminates, and covers the pseudocode", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames, 5);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
        const generator = mod.run(mod.defaultInput);
        for (const _ of generator) void _;
        expect(generator.next().done).toBe(true);
    });

    it("converges to a nondecreasing array on the tuned default", () => {
        const frames = framesFor(mod.defaultInput);
        const last = frames.at(-1);
        expect(last?.meta["sorted"]).toBe(true);
        const values = valuesOf(frames);
        expect(sorted(values)).toBe(true);
    });

    it("is deterministic: two runs produce identical frames", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });
});
