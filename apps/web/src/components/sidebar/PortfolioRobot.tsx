// Fork-only: the robot head in the Need you dashboard. It moves for a few seconds when it appears
// and when the pointer reaches it, then holds its last frame, so nothing repaints while you read.
import { useEffect, useRef } from "react";

import type { RobotHeadState } from "../../vendor/robot-heads/robotHeads";

export type PortfolioMood = "needed" | "flags" | "clear" | "stale";

const STATES: Record<PortfolioMood, RobotHeadState> = {
  needed: "thinking",
  flags: "confused",
  clear: "happy",
  stale: "sleeping",
};
const SIZE = 64;
const PLAY_SECONDS = 7;
const PARTY_SECONDS = 3;

async function mountRobot(host: HTMLElement, mood: PortfolioMood, signal: AbortSignal) {
  const robot = await import("../../vendor/robot-heads/robotHeads");
  if (signal.aborted) return;
  const canvas = host.ownerDocument.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;

  const state = STATES[mood];
  const shape = robot.getShape("rectangle");
  const frame = robot.frameFor(shape, true, SIZE);
  const palette = robot.palette("#ff6a5c", "#93a6c8", "#e8f2ff");
  const renderer = new robot.RobotRenderer();
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = frame.box + 2 * frame.padSide;
  const height = frame.box + frame.padTop + frame.padBottom;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  Object.assign(canvas.style, {
    position: "absolute",
    left: `${-frame.padSide}px`,
    top: `${-frame.padTop}px`,
    width: `${width}px`,
    height: `${height}px`,
    pointerEvents: "none",
  });
  host.replaceChildren(canvas);
  signal.addEventListener("abort", () => canvas.remove());

  const options = { floorShadow: true, antenna: true, hat: false };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const pose = robot.restPose(state);
    renderer.draw(context, frame, ratio, pose, null, state, shape, palette, options);
    return;
  }

  const sim = new robot.RobotSim(Math.random(), mood === "clear" ? "party" : state);
  let partying = mood === "clear";
  let played = 0;
  let last = 0;
  let request = 0;
  const step = (now: number) => {
    const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    played += seconds;
    if (partying && played > PARTY_SECONDS) {
      partying = false;
      sim.setState(state);
    }
    sim.update(seconds);
    renderer.draw(context, frame, ratio, sim.pose, sim, state, shape, palette, options);
    request = played < PLAY_SECONDS ? requestAnimationFrame(step) : 0;
  };
  const play = () => {
    played = 0;
    if (request) return;
    last = 0;
    request = requestAnimationFrame(step);
  };
  play();
  host.addEventListener(
    "pointerenter",
    () => {
      sim.poke();
      play();
    },
    { signal },
  );
  signal.addEventListener("abort", () => cancelAnimationFrame(request));
}

export function PortfolioRobot({ mood }: { readonly mood: PortfolioMood }) {
  const host = useRef<HTMLDivElement>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the robot draws on a canvas with its own animation loop, which React cannot own
  useEffect(() => {
    if (!host.current) return;
    const controller = new AbortController();
    void mountRobot(host.current, mood, controller.signal);
    return () => controller.abort();
  }, [mood]);

  return <div ref={host} aria-hidden className="relative size-16 shrink-0" />;
}
