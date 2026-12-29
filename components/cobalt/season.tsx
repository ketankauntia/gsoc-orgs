"use client";

import { useSyncExternalStore } from "react";
import { Eyebrow } from "./ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const PHASES = [
  { label: "Explore and contribute", detail: "Pick organizations, read their code, land small fixes", from: 9, to: 0 },
  { label: "Organizations apply", detail: "Google reviews mentoring organizations", from: 0, to: 1 },
  { label: "Proposals", detail: "Organizations announced late February; applications open in March", from: 2, to: 3 },
  { label: "Results and bonding", detail: "Accepted contributors announced, then community bonding", from: 4, to: 4 },
  { label: "Coding", detail: "Standard projects end in late summer; extended ones run longer", from: 5, to: 7 },
];

/** What the GSoC year usually looks like in a given month (recent cycles; Google sets exact dates). */
function seasonLine(month: number) {
  if (month === 0) return "Organizations are applying.";
  if (month === 1) return "Organizations are announced this month.";
  if (month === 2 || month === 3) return "Proposals are open.";
  if (month === 4) return "Results, then community bonding.";
  if (month >= 5 && month <= 7) return "Coding is underway.";
  return "A good time to start contributing.";
}

const subscribe = () => () => {};
const currentMonth = () => new Date().getMonth();

/** The home page is built once per deploy, so the browser supplies the month. `builtMonth` is the fallback. */
export function Season({ builtMonth }: { builtMonth: number }) {
  const month = useSyncExternalStore(subscribe, currentMonth, () => builtMonth);
  // Twelve months starting now, so "Now" is always the first column.
  const timelineMonths = Array.from({ length: 12 }, (_, index) => (month + index) % 12);
  const col = (calendarMonth: number) => (calendarMonth - month + 12) % 12;
  const phases = PHASES.map((phase) => {
    // A phase that wraps past the first column contains the current month: start it now.
    const wraps = col(phase.to) < col(phase.from);
    return { ...phase, start: wraps ? 0 : col(phase.from), end: col(phase.to) };
  });

  return (
    <>
      <div className="cb-split-heading">
        <div>
          <Eyebrow>THE GSOC YEAR</Eyebrow>
          <h2>
            It&apos;s {MONTHS[month]}.
            <br />
            <span className="cb-serif">{seasonLine(month)}</span>
          </h2>
        </div>
        <p>Google publishes exact dates each year. These months follow recent cycles: organizations are announced in late February and proposals open in March.</p>
      </div>
      <div className="cb-gantt" role="table" aria-label="The usual GSoC year">
        <div className="cb-gantt-row cb-gantt-months" role="row">
          <span role="columnheader" className="cb-gantt-corner"><span className="cb-sr-only">Phase</span></span>
          {timelineMonths.map((m, index) => <span key={m} role="columnheader" data-now={index === 0 || undefined}>{MONTHS[m].slice(0, 3)}</span>)}
        </div>
        {phases.map((phase) => (
          <div key={phase.label} className="cb-gantt-row" role="row">
            <span role="rowheader" className="cb-gantt-label"><strong>{phase.label}</strong><small>{phase.detail}</small></span>
            <span role="cell" className="cb-gantt-track">
              <span className="cb-gantt-bar" data-current={phase.start === 0 || undefined} style={{ gridColumn: `${phase.start + 1} / ${phase.end + 2}` }}>
                <span className="cb-sr-only">{MONTHS[timelineMonths[phase.start]]} to {MONTHS[timelineMonths[phase.end]]}</span>
              </span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
