/**
 * easter-computus.ts - Gregorian Easter Sunday (Meeus-Jones-Butcher).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Easter falls on the first Sunday after the first ecclesiastical full moon on
 * or after March 21. The Meeus-Jones-Butcher algorithm turns that rule into a
 * short chain of integer divisions and remainders: the golden number, the
 * century corrections, the epact-like offset h, and a weekday offset l. The
 * final two divisions decode the result into a month and a day.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid table shows every intermediate variable from a to m, then month
 *     and day.
 *   - The field computed in the current frame is highlighted.
 *   - The last frame reports the full date.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const FIELDS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "k", "l", "m", "month", "day"];

const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { year?: number } | null) ?? {};
    const year = Math.trunc(
        clamp(
            typeof task.year === "number" && Number.isFinite(task.year) ? task.year : 2024,
            1583,
            9999,
        ),
    );

    const values: Record<string, number> = {};
    let step = 0;

    const emit = (
        line: number,
        description: string,
        activeField: string,
        done = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = FIELDS.map((field, index) => {
            const value = values[field];
            return {
                id: `field-${field}`,
                type: "cell" as const,
                label: `${field} = ${value === undefined ? "-" : value}`,
                value: value === undefined ? "-" : value,
                state: (done ? "sorted" : field === activeField ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col: 0, field },
            };
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                year,
                a: values["a"] ?? 0,
                b: values["b"] ?? 0,
                c: values["c"] ?? 0,
                d: values["d"] ?? 0,
                e: values["e"] ?? 0,
                f: values["f"] ?? 0,
                g: values["g"] ?? 0,
                h: values["h"] ?? 0,
                i: values["i"] ?? 0,
                k: values["k"] ?? 0,
                l: values["l"] ?? 0,
                m: values["m"] ?? 0,
                month: values["month"] ?? 0,
                day: values["day"] ?? 0,
            },
        };
        step += 1;
        return frame;
    };

    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    values["a"] = a;
    values["b"] = b;
    values["c"] = c;
    yield emit(
        0,
        `For ${year}: golden number a = ${a}, century b = ${b}, year in century c = ${c}.`,
        "c",
    );

    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    values["d"] = d;
    values["e"] = e;
    values["f"] = f;
    values["g"] = g;
    yield emit(1, `Century corrections: d = ${d}, e = ${e}, f = ${f}, g = ${g}.`, "g");

    const h = (19 * a + b - d - g + 15) % 30;
    values["h"] = h;
    yield emit(2, `Paschal offset h = (19a + b - d - g + 15) mod 30 = ${h}.`, "h");

    const i = Math.floor(c / 4);
    const k = c % 4;
    values["i"] = i;
    values["k"] = k;
    yield emit(3, `Year corrections: i = ${i}, k = ${k}.`, "k");

    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    values["l"] = l;
    yield emit(4, `Weekday offset l = (32 + 2e + 2i - h - k) mod 7 = ${l}.`, "l");

    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    values["m"] = m;
    yield emit(5, `Month correction m = floor((a + 11h + 22l) / 451) = ${m}.`, "m");

    const month = Math.floor((h + l - 7 * m + 114) / 31);
    values["month"] = month;
    yield emit(6, `Month = floor((h + l - 7m + 114) / 31) = ${month}.`, "month");

    const day = ((h + l - 7 * m + 114) % 31) + 1;
    values["day"] = day;
    yield emit(7, `Day = ((h + l - 7m + 114) mod 31) + 1 = ${day}.`, "day");

    yield emit(8, `Done: Easter Sunday ${year} falls on ${MONTHS[month - 1]} ${day}.`, "day", true);
}

const module: AlgorithmModule = {
    id: "easter-computus",
    name: "Easter Computus (Gregorian)",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { year: 2024 },
    visualType: "grid",
    run,
    pseudocode: [
        "set a = year mod 19, b = floor(year / 100), c = year mod 100",
        "set d = floor(b/4), e = b mod 4, f = floor((b+8)/25), g = floor((b-f+1)/3)",
        "set h = (19a + b - d - g + 15) mod 30, the paschal full-moon offset",
        "set i = floor(c/4) and k = c mod 4",
        "set l = (32 + 2e + 2i - h - k) mod 7, the weekday offset",
        "set m = floor((a + 11h + 22l) / 451)",
        "month = floor((h + l - 7m + 114) / 31)",
        "day = ((h + l - 7m + 114) mod 31) + 1",
        "done: Easter Sunday is day/month of the given year",
    ],
    education: {
        intuition:
            "The date of Easter is astronomically motivated but arithmetically periodic. The moon phase is encoded by the 19-year Metonic cycle (a), while the century terms (b through g) correct the drift of the Julian calendar. The value h plays the role of the epact, l fixes the weekday, and one final linear expression decodes both the month and the day.",
        invariants: [
            "The result always lies between March 22 and April 25.",
            "The result is always a Sunday.",
            "All intermediate values are integers computed only from the year.",
        ],
        correctness:
            "The algorithm is a rearrangement of the ecclesiastical rule: h identifies the days from March 21 to the paschal full moon, and l adjusts that count to the following Sunday. The century corrections reproduce the Gregorian reform of the lunar and solar calendars. Decoding the combined offset by division and remainder yields the same date as the rule, which can be checked year by year.",
        complexityRationale:
            "There is a fixed number of divisions, remainders, and multiplications regardless of the year, so the running time and storage are constant.",
        uses: [
            "Computing liturgical calendars",
            "Scheduling holidays derived from Easter",
            "Teaching modular arithmetic and calendar cycles",
            "Historical date conversion",
        ],
        references: [
            "Meeus, Astronomical Algorithms, Chapter 8",
            "Butcher, The Ecclesiastical Calendar, 1876",
            "Knuth, The Art of Computer Programming, Volume 1, Section 1.3.2",
        ],
        workedExample:
            "For 2024: a = 10, b = 20, c = 24, d = 5, e = 0, f = 1, g = 6, h = 4, i = 6, k = 0, l = 5, m = 0. Then month = floor((4 + 5 + 114)/31) = 3 and day = (123 mod 31) + 1 = 31, giving March 31.",
    },
};

export default module;
