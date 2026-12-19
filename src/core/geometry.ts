// Radial pie-menu math adapted from Kando's upstream geometry conventions
// (SPDX-License-Identifier: MIT, Copyright Simon Schneegans & Kando contributors).

import type { RadialHitResult, WedgeSector } from './types';

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Normalizes any angle in degrees into the canonical [0, 360) range. */
export function normalizeAngle(degrees: number): number {
  const mod = degrees % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Computes the clockwise compass angle in degrees from a delta vector (dx, dy).
 * 0° = top (12 o'clock), 90° = right (3 o'clock), 180° = bottom, 270° = left.
 */
export function vectorToAngle(dx: number, dy: number): number {
  return normalizeAngle(toDegrees(Math.atan2(dy, dx)) + 90);
}

/** Converts a polar coordinate (compass angle in degrees, radius) to SVG Cartesian coordinates. */
export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): Point2D {
  const rad = toRadians(angleDeg - 90);
  return {
    x: cx + Math.cos(rad) * radius,
    y: cy + Math.sin(rad) * radius,
  };
}

/** Shortest angular distance between two angles in degrees, always in [0, 180]. */
export function getAngularDifference(a: number, b: number): number {
  const diff = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return Math.min(diff, 360 - diff);
}

function getEquivalentAngleSmallerThan(angle: number, than: number): number {
  const fullTurns = Math.floor((than - angle) / 360);
  return angle + fullTurns * 360;
}

function getEquivalentAngleLargerThan(angle: number, than: number): number {
  const fullTurns = Math.ceil((than - angle) / 360);
  return angle + fullTurns * 360;
}

function normalizeConsecutiveAngles(
  start: number,
  center: number,
  end: number,
): [number, number, number] {
  const normCenter = normalizeAngle(center);
  return [
    getEquivalentAngleSmallerThan(start, normCenter),
    normCenter,
    getEquivalentAngleLargerThan(end, normCenter),
  ];
}

/** Checks whether `angle` lies inside `(start, end]` across 360° wraparound boundaries. */
export function isAngleInWedge(angle: number, start: number, end: number): boolean {
  return (
    (angle > start && angle <= end) ||
    (angle - 360 > start && angle - 360 <= end) ||
    (angle + 360 > start && angle + 360 <= end)
  );
}

/**
 * Distributes angles for menu items around 360° while preserving optional fixed
 * `angle` overrides and reserving angular space for `parentBackAngle` inside submenus.
 */
export function computeWedgeAngles(
  items: readonly { readonly angle?: number }[],
  parentBackAngle?: number,
): number[] {
  const count = items.length;
  if (count === 0) return [];

  const normalizedParent =
    parentBackAngle !== undefined ? normalizeAngle(parentBackAngle) : undefined;

  const fixed: { angle: number; index: number }[] = [];
  items.forEach((item, index) => {
    if (typeof item.angle === 'number' && Number.isFinite(item.angle)) {
      let candidate = normalizeAngle(item.angle);
      if (
        normalizedParent !== undefined &&
        getAngularDifference(candidate, normalizedParent) < 0.5
      ) {
        candidate = normalizeAngle(candidate + 1);
      }
      fixed.push({ angle: candidate, index });
    }
  });

  // Ensure monotonic increasing fixed angles; drop out-of-order overrides gracefully.
  const orderedFixed: { angle: number; index: number }[] = [];
  for (const entry of fixed) {
    if (
      orderedFixed.length === 0 ||
      entry.angle > orderedFixed[orderedFixed.length - 1]!.angle
    ) {
      orderedFixed.push(entry);
    }
  }

  const angles = new Array<number>(count).fill(0);

  if (orderedFixed.length === 0) {
    if (normalizedParent === undefined) {
      const step = 360 / count;
      for (let i = 0; i < count; i += 1) {
        angles[i] = normalizeAngle(i * step);
      }
      return angles;
    }

    // Reserve a dedicated back-to-parent wedge at normalizedParent.
    const step = 360 / (count + 1);
    for (let i = 0; i < count; i += 1) {
      angles[i] = normalizeAngle(normalizedParent + (i + 1) * step);
    }
    return angles;
  }

  for (let fIdx = 0; fIdx < orderedFixed.length; fIdx += 1) {
    const startFixed = orderedFixed[fIdx]!;
    const endFixed = orderedFixed[(fIdx + 1) % orderedFixed.length]!;
    const beginAngle = startFixed.angle;
    let endAngle = endFixed.angle;
    if (endAngle <= beginAngle) {
      endAngle += 360;
    }

    angles[startFixed.index] = normalizeAngle(beginAngle);

    let spanItems = (endFixed.index - startFixed.index - 1 + count) % count;
    let parentInSpan = false;
    let shiftedParent = normalizedParent;

    if (shiftedParent !== undefined) {
      if (shiftedParent < beginAngle) {
        shiftedParent += 360;
      }
      parentInSpan = shiftedParent > beginAngle && shiftedParent < endAngle;
      if (parentInSpan) {
        spanItems += 1;
      }
    }

    const gap = (endAngle - beginAngle) / (spanItems + 1);
    let idx = (startFixed.index + 1) % count;
    let stepNum = 1;
    let needsParentSlot = parentInSpan;

    while (idx !== endFixed.index) {
      let candidateAngle = beginAngle + gap * stepNum;
      if (
        needsParentSlot &&
        shiftedParent !== undefined &&
        candidateAngle + gap / 2 > shiftedParent
      ) {
        stepNum += 1;
        candidateAngle = beginAngle + gap * stepNum;
        needsParentSlot = false;
      }
      angles[idx] = normalizeAngle(candidateAngle);
      idx = (idx + 1) % count;
      stepNum += 1;
    }
  }

  return angles;
}

/**
 * Computes wedge start/end boundaries around each item's center angle, plus an
 * optional reserved `parentSector` for back-navigation inside submenus.
 */
export function computeWedgeSectors(
  itemAngles: readonly number[],
  parentBackAngle?: number,
): {
  readonly sectors: readonly WedgeSector[];
  readonly parentSector?: WedgeSector;
} {
  const normalizedParent =
    parentBackAngle !== undefined ? normalizeAngle(parentBackAngle) : undefined;

  if (itemAngles.length === 0) {
    if (normalizedParent !== undefined) {
      return {
        sectors: [],
        parentSector: {
          index: -1,
          center: normalizedParent,
          start: normalizedParent - 180,
          end: normalizedParent + 180,
        },
      };
    }
    return { sectors: [] };
  }

  // Sort all active slots (items + optional parent) by compass angle so boundaries never overlap.
  type SlotEntry = { readonly index: number; readonly angle: number };
  const slots: SlotEntry[] = itemAngles.map((angle, index) => ({
    index,
    angle: normalizeAngle(angle),
  }));

  if (normalizedParent !== undefined) {
    slots.push({ index: -1, angle: normalizedParent });
  }

  slots.sort((a, b) => a.angle - b.angle);

  if (slots.length === 1) {
    const only = slots[0]!;
    return {
      sectors: [
        {
          index: only.index,
          center: only.angle,
          start: only.angle - 180,
          end: only.angle + 180,
        },
      ],
    };
  }

  const sectorByIndex = new Map<number, WedgeSector>();

  for (let i = 0; i < slots.length; i += 1) {
    const prev = slots[(i - 1 + slots.length) % slots.length]!;
    const curr = slots[i]!;
    const next = slots[(i + 1) % slots.length]!;

    const [prevNorm, currNorm, nextNorm] = normalizeConsecutiveAngles(
      prev.angle,
      curr.angle,
      next.angle,
    );

    const start = currNorm - (currNorm - prevNorm) * 0.5;
    const end = currNorm + (nextNorm - currNorm) * 0.5;

    sectorByIndex.set(curr.index, {
      index: curr.index,
      center: curr.angle,
      start,
      end,
    });
  }

  const sectors: WedgeSector[] = [];
  for (let i = 0; i < itemAngles.length; i += 1) {
    const sector = sectorByIndex.get(i);
    if (sector) {
      sectors.push(sector);
    }
  }

  const parentSector = sectorByIndex.get(-1);
  return parentSector ? { sectors, parentSector } : { sectors };
}

/**
 * Hit-tests a pointer offset `(dx, dy)` relative to the radial wheel center.
 * Follows Kando marking-menu semantics: once outside `innerRadius`, the angle
 * locks onto the matching wedge even when dragging past `outerRadius`.
 */
export function hitTestRadialPoint(
  dx: number,
  dy: number,
  innerRadius: number,
  outerRadius: number,
  sectors: readonly WedgeSector[],
  parentSector?: WedgeSector,
): RadialHitResult {
  const distance = Math.hypot(dx, dy);
  const angleDeg = distance > 0.0001 ? vectorToAngle(dx, dy) : 0;

  if (distance < innerRadius) {
    return {
      zone: 'center',
      index: -1,
      distance,
      angleDeg,
      withinRing: false,
    };
  }

  const withinRing = distance >= innerRadius && distance <= outerRadius;

  if (parentSector && isAngleInWedge(angleDeg, parentSector.start, parentSector.end)) {
    return {
      zone: 'back',
      index: -1,
      distance,
      angleDeg,
      withinRing,
    };
  }

  for (const sector of sectors) {
    if (isAngleInWedge(angleDeg, sector.start, sector.end)) {
      return {
        zone: 'wedge',
        index: sector.index,
        distance,
        angleDeg,
        withinRing,
      };
    }
  }

  return {
    zone: 'none',
    index: -1,
    distance,
    angleDeg,
    withinRing,
  };
}

/**
 * Generates an SVG path string for an annular wedge sector between `innerR` and `outerR`.
 * Gracefully handles full 360° single-item rings without collapsing arcs.
 */
export function describeAnnularSectorPath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngleDeg: number,
  endAngleDeg: number,
  padDeg = 1.6,
): string {
  const span = endAngleDeg - startAngleDeg;
  if (span >= 359.5) {
    const outerTop = polarToCartesian(cx, cy, outerR, 0);
    const outerBottom = polarToCartesian(cx, cy, outerR, 180);
    const innerTop = polarToCartesian(cx, cy, innerR, 0);
    const innerBottom = polarToCartesian(cx, cy, innerR, 180);
    return [
      `M ${outerTop.x.toFixed(2)} ${outerTop.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 1 1 ${outerBottom.x.toFixed(2)} ${outerBottom.y.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 1 1 ${outerTop.x.toFixed(2)} ${outerTop.y.toFixed(2)}`,
      `M ${innerTop.x.toFixed(2)} ${innerTop.y.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 1 0 ${innerBottom.x.toFixed(2)} ${innerBottom.y.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 1 0 ${innerTop.x.toFixed(2)} ${innerTop.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const effectivePad = Math.min(padDeg, span * 0.18);
  const start = startAngleDeg + effectivePad;
  const end = endAngleDeg - effectivePad;
  const sweep = end - start;
  const largeArc = sweep > 180 ? 1 : 0;

  const pOuterStart = polarToCartesian(cx, cy, outerR, start);
  const pOuterEnd = polarToCartesian(cx, cy, outerR, end);
  const pInnerEnd = polarToCartesian(cx, cy, innerR, end);
  const pInnerStart = polarToCartesian(cx, cy, innerR, start);

  return [
    `M ${pOuterStart.x.toFixed(2)} ${pOuterStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${pOuterEnd.x.toFixed(2)} ${pOuterEnd.y.toFixed(2)}`,
    `L ${pInnerEnd.x.toFixed(2)} ${pInnerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${pInnerStart.x.toFixed(2)} ${pInnerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}
