/** scripts/drum-bake.py 가 만드는 shape.ts 의 모양. 좌표는 physics.ts 와 같다. */
type P3 = readonly [number, number, number];
type P2 = readonly [number, number];
/** 반지름, 높이, 법선의 바깥쪽, 법선의 위쪽, 빛 그림의 세로 자리 */
export type ProfileRow = readonly [number, number, number, number, number];

export interface DrumPart {
  name: string;
  /** 0 도장, 1 크롬, 2 검은 고무, 3 솔질한 금속, 5 구멍 안쪽 */
  mat: number;
  /** 받침에 딸린 부품. 표지에서는 그리지 않는다 */
  tray: boolean;
  seg: number;
  at: P3;
  axis: P3;
  u: P2;
  rows: readonly ProfileRow[];
}

export interface DrumShape {
  parts: readonly DrumPart[];
  /** 공 여섯 개를 놓는, 양 끝이 둥근 받침 */
  pill: {
    half: number;
    seg: number;
    z: number;
    y: number;
    rad: number;
    sideU: P2;
    u: readonly number[];
    top: readonly [number, number, number, number];
    rows: readonly ProfileRow[];
    /** 검은 굽: 반지름, 위, 아래 */
    foot: P3;
  };
  /** 몸통을 뚫는 원통 */
  chute: { at: P3; axis: P3; cut: number };
  well: { step: number; open: number };
  floor: { y: number; rect: readonly [number, number, number, number] };
  paint: P3;
  light: { max: number; key: P3; shKey: readonly P3[]; shRest: readonly P3[] };
  studio: { lo: number; hi: number; levels: readonly P2[] };
}
