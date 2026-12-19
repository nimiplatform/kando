import { describe, expect, it } from 'vitest';
import {
  computeWedgeAngles,
  computeWedgeSectors,
  describeAnnularSectorPath,
  getAngularDifference,
  hitTestRadialPoint,
  isAngleInWedge,
  normalizeAngle,
  polarToCartesian,
  vectorToAngle,
} from './geometry';

describe('Kando radial geometry', () => {
  it('maps cardinal and diagonal vectors to clockwise compass angles (0° top)', () => {
    expect(vectorToAngle(0, -100)).toBeCloseTo(0, 5);
    expect(vectorToAngle(100, -100)).toBeCloseTo(45, 5);
    expect(vectorToAngle(100, 0)).toBeCloseTo(90, 5);
    expect(vectorToAngle(100, 100)).toBeCloseTo(135, 5);
    expect(vectorToAngle(0, 100)).toBeCloseTo(180, 5);
    expect(vectorToAngle(-100, 100)).toBeCloseTo(225, 5);
    expect(vectorToAngle(-100, 0)).toBeCloseTo(270, 5);
    expect(vectorToAngle(-100, -100)).toBeCloseTo(315, 5);
  });

  it('normalizes negative and overflow angles into [0, 360)', () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(450)).toBe(90);
    expect(normalizeAngle(360)).toBe(0);
    expect(getAngularDifference(350, 10)).toBe(20);
  });

  it('converts polar coordinates to SVG Cartesian points accurately', () => {
    const top = polarToCartesian(200, 200, 100, 0);
    expect(top.x).toBeCloseTo(200, 4);
    expect(top.y).toBeCloseTo(100, 4);

    const right = polarToCartesian(200, 200, 100, 90);
    expect(right.x).toBeCloseTo(300, 4);
    expect(right.y).toBeCloseTo(200, 4);
  });

  it('distributes wedge angles evenly and honors fixed-angle overrides', () => {
    expect(computeWedgeAngles([{}, {}, {}, {}])).toEqual([0, 90, 180, 270]);

    const withFixed = computeWedgeAngles([
      { angle: 30 },
      {},
      { angle: 210 },
      {},
    ]);
    expect(withFixed[0]).toBeCloseTo(30, 4);
    expect(withFixed[1]).toBeCloseTo(120, 4);
    expect(withFixed[2]).toBeCloseTo(210, 4);
    expect(withFixed[3]).toBeCloseTo(300, 4);
  });

  it('reserves angular space for the parent back-navigation wedge in submenus', () => {
    const angles = computeWedgeAngles([{}, {}, {}], 180);
    expect(angles).toHaveLength(3);
    // With 3 items + 1 parent slot at 180°, slots sit at 180°, 270°, 0°, 90°.
    expect(angles[0]).toBeCloseTo(270, 4);
    expect(angles[1]).toBeCloseTo(0, 4);
    expect(angles[2]).toBeCloseTo(90, 4);

    const { sectors, parentSector } = computeWedgeSectors(angles, 180);
    expect(sectors).toHaveLength(3);
    expect(parentSector).toBeDefined();
    expect(parentSector!.center).toBeCloseTo(180, 4);
    expect(isAngleInWedge(180, parentSector!.start, parentSector!.end)).toBe(true);
  });

  it('hit-tests center hub, outer wedges, infinite marking drag, and back sector', () => {
    const angles = computeWedgeAngles([{}, {}, {}], 180);
    const { sectors, parentSector } = computeWedgeSectors(angles, 180);

    // Inside center hub
    const centerHit = hitTestRadialPoint(12, -10, 64, 176, sectors, parentSector);
    expect(centerHit.zone).toBe('center');
    expect(centerHit.index).toBe(-1);

    // Top wedge (0°, index 1) within ring
    const topHit = hitTestRadialPoint(0, -120, 64, 176, sectors, parentSector);
    expect(topHit.zone).toBe('wedge');
    expect(topHit.index).toBe(1);
    expect(topHit.withinRing).toBe(true);

    // Infinite marking-menu drag beyond outerRadius toward right (90°, index 2)
    const farRightHit = hitTestRadialPoint(320, 4, 64, 176, sectors, parentSector);
    expect(farRightHit.zone).toBe('wedge');
    expect(farRightHit.index).toBe(2);
    expect(farRightHit.withinRing).toBe(false);

    // Dragging down (180°) hits the reserved parent back wedge
    const backHit = hitTestRadialPoint(2, 130, 64, 176, sectors, parentSector);
    expect(backHit.zone).toBe('back');
  });

  it('generates valid SVG annular sector paths for standard and full-circle wedges', () => {
    const quadPath = describeAnnularSectorPath(230, 230, 64, 176, -45, 45);
    expect(quadPath.startsWith('M ')).toBe(true);
    expect(quadPath.includes('A 176 176')).toBe(true);
    expect(quadPath.endsWith('Z')).toBe(true);

    const fullRingPath = describeAnnularSectorPath(230, 230, 64, 176, 0, 360);
    expect(fullRingPath.includes('A 176 176 0 1 1')).toBe(true);
    expect(fullRingPath.includes('A 64 64 0 1 0')).toBe(true);
  });
});
