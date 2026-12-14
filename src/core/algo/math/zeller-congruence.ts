/**
 * zeller-congruence.ts - Day of the week for a Gregorian date.
 *
 * Zeller's congruence evaluates a single integer expression modulo seven. For
 * a date with day q, month m (March = 3, ..., December = 12, January = 13,
 * February = 14 of the previous year) and year y split into century J and
 * year-of-century K:
 *
 *   h = (q + floor(13(m + 1) / 5) + K + floor(K / 4) + floor(J / 4) + 5J) mod 7
 *
 * The residue h = 0 means Saturday, 1 Sunday, and so on up to 6 for Friday.
 *
 *   Time:  O(1)
 *   Space: O(1)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ZellerInput {
    year?: number;
    month?: number;
    day?: number;
}

/** Weekday names indexed by the Zeller residue h. */
const WEEKDAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/**
 * Build one bar per numeric quantity shown in a frame.
 *
 * @param items Label and value pairs.
 * @param states Optional per-bar state overrides.
 * @returns Bar entities.
 */
function makeBars(
    items: Array<{ label: string; value: number }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Zeller congruence generator.
 *
 * @param input `{ year, month, day }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ZellerInput | null) ?? {};
    const year = Math.min(
        9999,
        Math.max(1, Math.trunc(typeof task.year === "number" && Number.isFinite(task.year) ? task.year : 2000)),
    );
    const month = Math.min(12, Math.max(1, Math.trunc(typeof task.month === "number" ? task.month : 1)));
    const day = Math.min(31, Math.max(1, Math.trunc(typeof task.day === "number" ? task.day : 1)));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([
            { label: `day q = ${day}`, value: day },
            { label: `month = ${month}`, value: month },
            { label: `year = ${year}`, value: year },
        ]),
        edges: [],
        description: `Read the date ${year}-${month}-${day} and prepare Zeller's congruence.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { year, month, day },
    };
    step += 1;

    let m = month;
    let y = year;
    if (m < 3) {
        m += 12;
        y -= 1;
    }
    yield {
        stepNumber: step,
        entities: makeBars([
            { label: `adjusted month m = ${m}`, value: m },
            { label: `adjusted year y = ${y}`, value: y },
        ]),
        edges: [],
        description:
            month < 3
                ? `January and February count as months 13 and 14 of the previous year: m = ${m}, y = ${y}.`
                : `March through December keep their number: m = ${m}, y = ${y}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { month: m, year: y },
    };
    step += 1;

    const K = ((y % 100) + 100) % 100;
    const J = Math.floor(y / 100);
    yield {
        stepNumber: step,
        entities: makeBars([
            { label: `year of century K = ${K}`, value: K },
            { label: `century J = ${J}`, value: J },
        ]),
        edges: [],
        description: `Split ${y} into century J = ${J} and year of century K = ${K}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { K, J },
    };
    step += 1;

    const q = day;
    const monthTerm = Math.floor((13 * (m + 1)) / 5);
    const quarterK = Math.floor(K / 4);
    const quarterJ = Math.floor(J / 4);
    const centuryTerm = 5 * J;
    const raw = q + monthTerm + K + quarterK + quarterJ + centuryTerm;
    const h = ((raw % 7) + 7) % 7;
    yield {
        stepNumber: step,
        entities: makeBars(
            [
                { label: `q = ${q}`, value: q },
                { label: `floor(13(m+1)/5) = ${monthTerm}`, value: monthTerm },
                { label: `K = ${K}`, value: K },
                { label: `floor(K/4) = ${quarterK}`, value: quarterK },
                { label: `floor(J/4) = ${quarterJ}`, value: quarterJ },
                { label: `5J = ${centuryTerm}`, value: centuryTerm },
                { label: `h = ${h}`, value: h },
            ],
            ["idle", "idle", "idle", "idle", "idle", "idle", "active"],
        ),
        edges: [],
        description: `Sum the six terms to ${raw} and reduce modulo 7: h = ${h}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { raw, h },
    };
    step += 1;

    const weekday = WEEKDAYS[h] ?? "Saturday";
    yield {
        stepNumber: step,
        entities: makeBars([{ label: `h = ${h} -> ${weekday}`, value: h }], ["comparing"]),
        edges: [],
        description: `The residue h = ${h} maps to ${weekday} because 0 is Saturday and 6 is Friday.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { h, weekday },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([{ label: weekday, value: h }], ["sorted"]),
        edges: [],
        description: `Done: ${year}-${month}-${day} falls on a ${weekday}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { weekday, h },
    };
}

/** The Zeller congruence module. */
const module: AlgorithmModule = {
    id: "zeller-congruence",
    name: "Zeller's Congruence",
    category: "math",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { year: 2000, month: 1, day: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "read day q, month m, and year y",
        "if m is January or February, add 12 to m and subtract 1 from y",
        "set K = y mod 100 and J = floor(y / 100)",
        "set h = (q + floor(13(m+1)/5) + K + floor(K/4) + floor(J/4) + 5J) mod 7",
        "map h = 0 to Saturday, 1 to Sunday, ..., 6 to Friday",
        "return the weekday name",
    ],
    education: {
        intuition:
            "A calendar is a modular counter. Zeller's congruence adds up the contributions of the day, the month, the year within the century, and the century itself, all weighted so their total advances by exactly one for each successive day. Reducing that total modulo seven leaves a residue that names the weekday.",
        invariants: [
            "The residue h is always between 0 and 6.",
            "Shifting the date forward by one day increases the raw sum by one, so h advances by one modulo 7.",
            "For January and February the month and year are adjusted together, keeping the day count continuous across the new year.",
            "The mapping h = 0 to Saturday through h = 6 to Friday is a fixed rotation, not a reordering.",
        ],
        correctness:
            "The Gregorian calendar repeats every 400 years, and its day count can be written as a sum of independent terms for the day, month, year-of-century, and century. Each term in the formula is the number of days that component contributes modulo 7, including the leap-day corrections floor(K/4) and floor(J/4). Because the total day count and the formula agree modulo 7 for every date, the residue identifies the weekday exactly; a direct comparison against the proleptic Gregorian calendar confirms it for every date.",
        complexityRationale:
            "The formula evaluates a fixed number of additions, floor divisions, and one modulo operation, so both time and space are constant regardless of the date.",
        uses: [
            "Calendar and scheduling software that must name a weekday",
            "Date arithmetic in spreadsheets and databases",
            "Historical and astronomical date conversion",
        ],
        references: [
            "Zeller, Kalender-Formeln, Acta Mathematica, 1886",
            "Dershowitz and Reingold, Calendrical Calculations",
            "Richards, Mapping Time: The Calendar and Its History",
        ],
        workedExample:
            "For January 1, 2000: January becomes m = 13 of y = 1999, so K = 99 and J = 19. Then h = (1 + floor(13*14/5) + 99 + floor(99/4) + floor(19/4) + 5*19) mod 7 = (1 + 36 + 99 + 24 + 4 + 95) mod 7 = 259 mod 7 = 0, which is Saturday.",
    },
};

export default module;
