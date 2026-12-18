/**
 * amazons.test.ts - Board legality, independent territory BFS, best-move
 * selection, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./amazons";

const DIRECTIONS: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
];

function kindsOf(frame: VisualFrame): string[] {
    return frame.entities.map((entity) => String(entity.metadata["kind"]));
}

/** Independent breadth-free ray count of reachable empty squares. */
function referenceTerritory(kinds: string[], size: number, player: string): number {
    const seen = new Set<number>();
    for (let index = 0; index < kinds.length; index += 1) {
        if (kinds[index] !== player) continue;
        const row = Math.floor(index / size);
        const col = index % size;
        for (const [dr, dc] of DIRECTIONS) {
            let r = row + dr;
            let c = col + dc;
            while (r >= 0 && r < size && c >= 0 && c < size && kinds[r * size + c] === "empty") {
                seen.add(r * size + c);
                r += dr;
                c += dc;
            }
        }
    }
    return seen.size;
}

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size * size);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(
            frame.entities.every(
                (e) =>
                    typeof e.metadata["row"] === "number" && typeof e.metadata["col"] === "number",
            ),
        ).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();

        const kinds = kindsOf(frame);
        expect(kinds.filter((k) => k === "white").length).toBe(2);
        expect(kinds.filter((k) => k === "black").length).toBe(2);
        expect(frame.meta["whiteTerritory"]).toBe(referenceTerritory(kinds, size, "white"));
        expect(frame.meta["blackTerritory"]).toBe(referenceTerritory(kinds, size, "black"));
    });
}

describe("Game of the Amazons", () => {
    it("keeps the board legal and the territory counts honest", () => {
        const input = mod.defaultInput as { size: number; maxCandidates: number };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.size);

        for (const frame of frames) {
            if (frame.meta["phase"] === "score") {
                expect(frame.meta["score"]).toBe(
                    Number(frame.meta["whiteTerritory"]) - Number(frame.meta["blackTerritory"]),
                );
            }
        }
    });

    it("applies and undoes each candidate exactly", () => {
        const input = mod.defaultInput as { size: number; maxCandidates: number };
        const frames = [...mod.run(input)];
        for (let i = 1; i < frames.length; i += 1) {
            const before = kindsOf(frames[i - 1]!);
            const after = kindsOf(frames[i]!);
            const changed = before
                .map((kind, index) => (kind !== after[index] ? index : -1))
                .filter((index) => index >= 0);
            const phase = frames[i]!.meta["phase"];
            if (phase === "apply") {
                const from = Number(frames[i]!.meta["from"]);
                const to = Number(frames[i]!.meta["to"]);
                const shot = Number(frames[i]!.meta["shot"]);
                // The arrow may land on the square the amazon just vacated.
                expect(changed.length).toBe(shot === from ? 2 : 3);
                expect(before[from]).toBe("white");
                expect(before[to]).toBe("empty");
                expect(before[shot]).toBe(shot === from ? "white" : "empty");
                expect(after[from]).toBe(shot === from ? "blocked" : "empty");
                expect(after[to]).toBe("white");
                expect(after[shot]).toBe("blocked");
            } else if (phase === "undo") {
                expect(changed.length).toBeGreaterThanOrEqual(2);
            }
        }
    });

    it("plays the highest-scoring evaluated candidate", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const scores = frames
            .filter((f) => f.meta["phase"] === "score")
            .map((f) => Number(f.meta["score"]));
        expect(scores.length).toBeGreaterThan(0);
        const final = frames[frames.length - 1]!;
        expect(final.meta["phase"]).toBe("done");
        expect(Number(final.meta["score"])).toBe(Math.max(...scores));
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
