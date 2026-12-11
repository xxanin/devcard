import { profile } from "@/app/data/profile";

import { pad2 } from "../utils/format";
import { openUrl } from "../utils/open-url";
import { setSfx, sfx } from "../utils/sfx";
import { MAX_FREQUENCY, MIN_FREQUENCY } from "../utils/targets";

export type TerminalApi = {
  warp(link: number, moon: number): void;
  tune(frequency: number): void;
  ping(): void;
  found(): boolean;
};

export type LineKind = "in" | "out" | "err" | "ok";
export type Line = { kind: LineKind; text: string };
export type CommandResult = { lines: Line[]; action?: "close" | "clear" };

export const COMMANDS = ["help", "whoami", "about", "ls", "open", "warp", "cat", "freq", "ping", "date", "sound", "contact", "sudo", "clear", "exit"];

const MAIL = profile.links.find((link) => link.url.startsWith("mailto:"))!.url;
const MAILTO_PREFIX = "mailto:".length;
const HIRE_DELAY = 600;
const PROJECTS_LINK = profile.links.findIndex((link) => link.list === "projects");
const JOBS_LINK = profile.links.findIndex((link) => link.list === "jobs");

const HELP = [
  { usage: "whoami", does: "who you are here" },
  { usage: "about", does: "a short brief on the operator" },
  { usage: "ls [projects|jobs]", does: "list uplinks and what orbits them" },
  { usage: "open <name>", does: "open a link" },
  { usage: "warp <name|home>", does: "fly to a planet or moon" },
  { usage: "cat cv", does: "print the cv" },
  { usage: "freq <mhz>", does: "tune the comms radio" },
  { usage: "ping", does: "send a radar ping" },
  { usage: "date", does: "your time and the operator's" },
  { usage: "sound on|off", does: "ui sound" },
  { usage: "contact", does: "write an email" },
  { usage: "clear", does: "clear the screen" },
  { usage: "exit", does: "close the terminal" },
];
const HELP_COLUMN = Math.max(...HELP.map((entry) => entry.usage.length)) + 2;

type Destination = { name: string; link: number; moon: number; url: string };

export function destinations(found: boolean): Destination[] {
  return profile.links.flatMap((link, i) => {
    if (link.secret && !found) return [];
    const moons = (link.satellites ?? []).map((sat, j) => ({ name: sat.label.toLowerCase(), link: i, moon: j, url: sat.url }));
    return [{ name: link.label.toLowerCase(), link: i, moon: -1, url: link.url }, ...moons];
  });
}

function operatorTime() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }).format(new Date());
}

function listFilter(arg: string) {
  if (arg.startsWith("p")) return PROJECTS_LINK;
  if (arg.startsWith("j")) return JOBS_LINK;
  return null;
}

export function runCommand(raw: string, api: TerminalApi): CommandResult {
  const [command = "", ...args] = raw.trim().split(/\s+/);
  const arg = args.join(" ").toLowerCase();
  const lines: Line[] = [];
  const say = (text: string, kind: LineKind = "out") => lines.push({ kind, text });
  const all = destinations(api.found());
  const find = (name: string) => (name ? (all.find((d) => d.name === name) ?? all.find((d) => d.name.startsWith(name))) : undefined);

  switch (command.toLowerCase()) {
    case "":
      break;
    case "help":
      HELP.forEach((entry) => say(`${entry.usage.padEnd(HELP_COLUMN)}${entry.does}`));
      break;
    case "whoami":
      say("visitor. clearance: guest. operator on duty: artem kravchenko");
      break;
    case "about":
      say(profile.brief);
      break;
    case "ls": {
      const only = listFilter(arg);
      profile.links.forEach((link, i) => {
        if (link.secret && !api.found()) return;
        if (only !== null && only !== i) return;
        say(`${pad2(i + 1)} ${link.label.padEnd(10)} ${link.tag}`, "ok");
        link.satellites?.forEach((sat) => say(`   └ ${sat.label.padEnd(22)} ${sat.tag}`));
      });
      break;
    }
    case "open": {
      const target = find(arg);
      if (!target || target.url === "#") {
        say(`open: no such uplink: ${arg || "(none)"}`, "err");
        break;
      }
      say(`opening ${target.url}`, "ok");
      openUrl(target.url);
      break;
    }
    case "warp": {
      if (arg === "home" || arg === "") {
        api.warp(-1, -1);
        say("returning to home position", "ok");
        break;
      }
      const target = find(arg);
      if (!target) {
        say(`warp: no target named '${arg}'`, "err");
        break;
      }
      api.warp(target.link, target.moon);
      say(`course laid in: ${target.name}. engaging.`, "ok");
      break;
    }
    case "cat":
      if (!arg.startsWith("cv")) {
        say(`cat: ${arg || "(none)"}: no such file`, "err");
        break;
      }
      profile.stats.forEach((stat) => say(`${stat.key.padEnd(6)} ${stat.value}${stat.note ? `  (${stat.note})` : ""}`));
      profile.links[JOBS_LINK].satellites?.forEach((job) => say(`  ${job.tag.padEnd(8)} ${job.label}: ${job.brief}`));
      say("full pdf: open cv", "ok");
      break;
    case "freq": {
      const value = Number(arg);
      if (!Number.isFinite(value) || value < MIN_FREQUENCY || value > MAX_FREQUENCY) {
        say(`freq: give a frequency between ${MIN_FREQUENCY.toFixed(2)} and ${MAX_FREQUENCY.toFixed(2)}`, "err");
        break;
      }
      api.tune(value);
      say(`tuning to ${value.toFixed(2)} MHz…`, "ok");
      break;
    }
    case "ping":
      api.ping();
      say("ping sent. listening for echoes…", "ok");
      break;
    case "date":
      say(`local ${new Date().toLocaleTimeString("en-GB")} · operator (poznań) ${operatorTime()}`);
      break;
    case "sound":
      if (arg !== "on" && arg !== "off") {
        say("sound: on|off", "err");
        break;
      }
      setSfx(arg === "on");
      say(`ui sound ${arg}`, "ok");
      break;
    case "contact":
    case "mail":
      say(`channel open: ${MAIL.slice(MAILTO_PREFIX)}`, "ok");
      window.open(MAIL, "_self");
      break;
    case "sudo":
      if (!/^hire\s+artem/.test(arg)) {
        say("visitor is not in the sudoers file. this incident will be reported.", "err");
        break;
      }
      say("[sudo] password for visitor: ********");
      say("permission granted. opening a channel to the operator.", "ok");
      sfx.lock();
      setTimeout(() => window.open(`${MAIL}?subject=Let's%20talk`, "_self"), HIRE_DELAY);
      break;
    case "rm":
      say(arg.includes("-rf") ? "nice try." : "rm: permission denied", "err");
      break;
    case "exit":
      return { lines, action: "close" };
    case "clear":
      return { lines, action: "clear" };
    default:
      say(`command not found: ${command}. try 'help'`, "err");
  }
  return { lines };
}
