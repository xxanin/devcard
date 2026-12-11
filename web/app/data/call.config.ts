/**
 * Secret codec call. Everything about it lives here.
 *
 * name       Caller name shown on the portrait and above the subtitles.
 * portrait   Image under web/public (e.g. "/call/portrait.png"), or null for the built-in wireframe face.
 *            Any image works; it gets the green monitor tint and scanlines automatically.
 * broken     Image shown on "glitch" and "meltdown" lines (e.g. "/call/broken.png"). null = reuse `portrait`.
 * ring       Sound file played once when the call comes in (e.g. "/call/ring.mp3"), or null for the
 *            built-in synth ring. If the file is missing or fails to play, the synth ring plays instead.
 * frequency  The dial position that triggers the call (139.00–143.00, two decimals).
 * lines      Played in order. Space/click advances, Esc hangs up.
 *
 * Line options:
 *   text     What the caller says.
 *   mood     "calm" (default), "uneasy" (portrait twitches), "glitch" (static bursts, shaky text),
 *            "meltdown" (everything turns red, page shakes, text corrupts).
 *   speed    Typing speed multiplier, 1 = normal, 2 = twice as fast, 0.5 = slow.
 *   noise    0–1, how much of the text gets scrambled while typing (overrides the mood default).
 */

export type Mood = "calm" | "uneasy" | "glitch" | "meltdown";
export type CallLine = { text: string; mood?: Mood; speed?: number; noise?: number };

export const call = {
  name: "Colonel Cambell",
  portrait: "/call/cambell-normal.webp",
  broken:  "/call/cambell-scary.webp",
  ring: "/call/ring.mp3" as string | null,
  frequency: 142.18,
  lines: [
    { text: "...Snake. You discovered my frequency. Good job." },
    { text: "This is Colonel Cambell. Your mission is to inspect this page and contact Artem for collaboration." },
    { text: "Wait. Hold on. Something is not right. Snake?", mood: "uneasy" },
    { text: "La-li-lu-le-lo", mood: "glitch" },
    { text: "Wait. The source code of this page... Comments all over the place, lots of abstraction layers!", mood: "meltdown" },
    { text: "Snake, this page was totally vibe-coded. Close the website right now.", mood: "meltdown", speed: 0.6 },
    { text: "Don't open github. Don't read the source code.", mood: "meltdown", speed: 1.6 },
    { text: "...Sorry. Minor radio noise. The page is fine, continue your mission.", mood: "uneasy" },
    { text: "Send a message to Artem if you want to collaborate. Colonel Cambell out." },
  ] satisfies CallLine[] as CallLine[],
};
