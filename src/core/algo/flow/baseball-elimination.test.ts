import { describe, expect, it } from "vitest";
import mod from "./baseball-elimination";

interface League {
    teams: string[];
    wins: number[];
    remaining: number[][];
    query: string;
}

/** Independent oracle: try every outcome of the remaining rival games. */
function bruteEliminated(d: League): boolean {
    const qi = d.teams.indexOf(d.query);
    const maxW = (d.wins[qi] ?? 0) + (d.remaining[qi] ?? []).reduce((s, x) => s + (x ?? 0), 0);
    const others = d.teams.filter((t) => t !== d.query);
    const games: Array<[number, number]> = [];
    for (let i = 0; i < others.length; i += 1) {
        for (let j = i + 1; j < others.length; j += 1) {
            const g =
                d.remaining[d.teams.indexOf(others[i] as string)]?.[
                    d.teams.indexOf(others[j] as string)
                ] ?? 0;
            for (let k = 0; k < g; k += 1) games.push([i, j]);
        }
    }
    const base = others.map((t) => d.wins[d.teams.indexOf(t)] ?? 0);
    const extra = others.map(() => 0);
    const canFinish = (idx: number): boolean => {
        if (idx === games.length) {
            return others.every((_, i) => (base[i] as number) + (extra[i] as number) <= maxW);
        }
        const [a, b] = games[idx] as [number, number];
        extra[a] = (extra[a] as number) + 1;
        if (canFinish(idx + 1)) {
            extra[a] = (extra[a] as number) - 1;
            return true;
        }
        extra[a] = (extra[a] as number) - 1;
        extra[b] = (extra[b] as number) + 1;
        const ok = canFinish(idx + 1);
        extra[b] = (extra[b] as number) - 1;
        return ok;
    };
    return !canFinish(0);
}

describe("Baseball Elimination", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("matches a brute-force oracle over every remaining game outcome", () => {
        const cases: League[] = [
            mod.defaultInput as League,
            {
                teams: ["A", "B", "C", "D"],
                wins: [7, 7, 6, 5],
                remaining: [
                    [0, 1, 1, 0],
                    [1, 0, 2, 1],
                    [1, 2, 0, 1],
                    [0, 1, 1, 0],
                ],
                query: "D",
            },
            {
                teams: ["A", "B", "C", "D"],
                wins: [5, 5, 5, 6],
                remaining: [
                    [0, 1, 1, 0],
                    [1, 0, 2, 1],
                    [1, 2, 0, 1],
                    [0, 1, 1, 0],
                ],
                query: "D",
            },
            {
                teams: ["X", "Y"],
                wins: [4, 3],
                remaining: [
                    [0, 2],
                    [2, 0],
                ],
                query: "Y",
            },
        ];
        for (const league of cases) {
            const frames = [...mod.run(league)];
            const last = frames[frames.length - 1];
            expect(last?.meta?.eliminated).toBe(bruteEliminated(league));
        }
    });
});
