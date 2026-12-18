/**
 * naming-game.test.ts - Independent inventory simulation, frame shape,
 * termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./naming-game";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
};

const WORDS: Record<string, string[]> = {
    A: ["red"],
    B: ["blue", "red"],
    C: ["blue"],
    D: ["green", "blue"],
};

interface Event {
    speaker: string;
    listener: string;
    word: string;
    success: boolean;
}

function oracle(): { events: Event[]; inventories: Map<string, string[]>; consensus: boolean } {
    const labels = Object.keys(WORDS).sort();
    const inventories = new Map<string, string[]>(
        labels.map((label) => [label, [...WORDS[label]!]]),
    );
    const pairs: Array<[string, string]> = [
        ["A", "B"],
        ["B", "C"],
        ["C", "D"],
    ];
    const max = 24;
    const isConsensus = (): boolean => {
        const first = inventories.get(labels[0]!)!;
        if (first.length !== 1) return false;
        return labels.every((label) => {
            const words = inventories.get(label)!;
            return words.length === 1 && words[0] === first[0];
        });
    };
    const events: Event[] = [];
    let interactions = 0;
    while (interactions < max && !isConsensus()) {
        const pair = pairs[Math.floor(interactions / 2) % pairs.length]!;
        const [speaker, listener] = interactions % 2 === 0 ? pair : [pair[1], pair[0]];
        const speakerWords = inventories.get(speaker)!;
        const word = speakerWords[speakerWords.length - 1]!;
        const success = inventories.get(listener)!.includes(word);
        if (success) {
            inventories.set(speaker, [word]);
            inventories.set(listener, [word]);
        } else {
            inventories.get(listener)!.push(word);
        }
        events.push({ speaker, listener, word, success });
        interactions += 1;
    }
    return { events, inventories, consensus: isConsensus() };
}

function parseInventory(entry: string): [string, string[]] {
    const [label, rest] = entry.split(":[");
    const words = (rest ?? "").replace(/\]$/, "");
    return [label!, words.length > 0 ? words.split(",") : []];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Naming Game", () => {
    it("emits well-formed graph frames within the pseudocode range", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            for (const entry of frame.meta["inventories"] as string[]) {
                expect(parseInventory(entry)[1].length).toBeGreaterThan(0);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("matches an independent inventory simulation event by event", () => {
        const expected = oracle();
        const frames = collect(mod.defaultInput);
        const events: Event[] = [];
        for (const frame of frames) {
            if (!("success" in frame.meta)) continue;
            events.push({
                speaker: frame.meta["speaker"] as string,
                listener: frame.meta["listener"] as string,
                word: frame.meta["word"] as string,
                success: frame.meta["success"] as boolean,
            });
        }
        expect(events).toEqual(expected.events);

        const final = frames[frames.length - 1]!;
        const actual = new Map<string, string[]>();
        for (const entry of final.meta["inventories"] as string[]) {
            const [label, words] = parseInventory(entry);
            actual.set(label, words);
        }
        expect(actual).toEqual(expected.inventories);
        expect(final.meta["consensus"]).toBe(expected.consensus);
    });

    it("updates the stored-word total according to the interaction outcome", () => {
        const frames = collect(mod.defaultInput);
        let before: Map<string, string[]> | null = null;
        for (const frame of frames) {
            const current = new Map<string, string[]>();
            for (const entry of frame.meta["inventories"] as string[]) {
                const [label, words] = parseInventory(entry);
                current.set(label, words);
            }
            if ("success" in frame.meta && before !== null) {
                const beforeTotal = [...before.values()].reduce(
                    (sum, words) => sum + words.length,
                    0,
                );
                const afterTotal = [...current.values()].reduce(
                    (sum, words) => sum + words.length,
                    0,
                );
                if (frame.meta["success"] as boolean) {
                    const speaker = frame.meta["speaker"] as string;
                    const listener = frame.meta["listener"] as string;
                    const expected =
                        beforeTotal -
                        (before.get(speaker)!.length - 1) -
                        (before.get(listener)!.length - 1);
                    expect(afterTotal).toBe(expected);
                    expect(current.get(speaker)).toEqual([frame.meta["word"]]);
                    expect(current.get(listener)).toEqual([frame.meta["word"]]);
                } else {
                    expect(afterTotal).toBe(beforeTotal + 1);
                }
            }
            before = current;
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
