export type RobotHeadState = "thinking" | "confused" | "party" | "happy" | "sleeping";

interface Shape {
  readonly name: string;
}
interface Frame {
  readonly box: number;
  readonly padTop: number;
  readonly padBottom: number;
  readonly padSide: number;
}
interface Pose {
  readonly yaw: number;
}
interface Palette {
  readonly led: readonly [number, number, number];
}

export class RobotSim {
  constructor(seed: number, state: RobotHeadState);
  readonly pose: Pose;
  setState(state: RobotHeadState): void;
  update(seconds: number): void;
  poke(): void;
}

export class RobotRenderer {
  draw(
    context: CanvasRenderingContext2D,
    frame: Frame,
    devicePixelRatio: number,
    pose: Pose,
    sim: RobotSim | null,
    state: RobotHeadState,
    shape: Shape,
    palette: Palette,
    options: { readonly floorShadow: boolean; readonly antenna: boolean; readonly hat: boolean },
  ): void;
}

export function getShape(name: "rectangle" | "square" | "circle" | "hexagon"): Shape;
export function frameFor(shape: Shape, antenna: boolean, size: number, hat?: boolean): Frame;
export function palette(shell: string, trim: string, screen: string): Palette;
export function restPose(state: RobotHeadState): Pose;
