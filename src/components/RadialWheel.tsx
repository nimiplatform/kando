import { useMemo, useRef, useState } from 'react';
import {
  computeWedgeAngles,
  computeWedgeSectors,
  describeAnnularSectorPath,
  hitTestRadialPoint,
  normalizeAngle,
  polarToCartesian,
  type Point2D,
} from '@/core/geometry';
import { getActionKindShortCode } from '@/core/menu-tree';
import type { KandoThemeConfig, TriggerMethod, WedgeItem } from '@/core/types';

export interface RadialWheelProps {
  readonly centerName: string;
  readonly centerIcon: string;
  readonly centerSubtext?: string;
  readonly items: readonly WedgeItem[];
  readonly theme: KandoThemeConfig;
  readonly canGoBack?: boolean;
  readonly parentBackAngle?: number;
  readonly selectedWedgeId?: string | null;
  readonly interactive?: boolean;
  readonly compact?: boolean;
  readonly testId?: string;
  readonly onSelectWedge?: (
    item: WedgeItem,
    meta: { readonly method: TriggerMethod; readonly angleDeg: number },
  ) => void;
  readonly onGoBack?: (method: TriggerMethod) => void;
}

const VIEW_SIZE = 460;
const CX = VIEW_SIZE / 2;
const CY = VIEW_SIZE / 2;
const CENTER_R = 54;
const INNER_R = 64;
const OUTER_R = 176;
const HOVER_OUTER_R = 188;
const ACCENT_RIM_INNER = 169;
const ACCENT_RIM_OUTER = 176;

function truncateLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, maxLen - 1)}…`;
}

export function RadialWheel({
  centerName,
  centerIcon,
  centerSubtext,
  items,
  theme,
  canGoBack = false,
  parentBackAngle,
  selectedWedgeId = null,
  interactive = true,
  compact = false,
  testId,
  onSelectWedge,
  onGoBack,
}: RadialWheelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredBack, setHoveredBack] = useState(false);

  // Marking-menu gesture stroke state
  const [isDragging, setIsDragging] = useState(false);
  const [trailPoints, setTrailPoints] = useState<readonly Point2D[]>([]);
  const [dragAimAngle, setDragAimAngle] = useState<number | null>(null);
  const dragMovedRef = useRef(false);
  const pointerDownPosRef = useRef<Point2D | null>(null);
  const suppressNextClickRef = useRef(false);

  const effectiveParentAngle = canGoBack
    ? normalizeAngle(parentBackAngle ?? 180)
    : undefined;

  const { sectors, parentSector } = useMemo(() => {
    const angles = computeWedgeAngles(items, effectiveParentAngle);
    return computeWedgeSectors(angles, effectiveParentAngle);
  }, [items, effectiveParentAngle]);

  const toSvgCoords = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: CX, y: CY };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: CX, y: CY };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW_SIZE,
      y: ((clientY - rect.top) / rect.height) * VIEW_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || (e.button !== undefined && e.button !== 0)) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    pointerDownPosRef.current = pt;
    dragMovedRef.current = false;
    setIsDragging(true);
    setTrailPoints([{ x: CX, y: CY }, pt]);

    const hit = hitTestRadialPoint(
      pt.x - CX,
      pt.y - CY,
      INNER_R,
      OUTER_R,
      sectors,
      parentSector,
    );
    if (hit.zone === 'wedge') {
      setHoveredIndex(hit.index);
      setHoveredBack(false);
      setDragAimAngle(Math.round(hit.angleDeg));
    } else if (hit.zone === 'back') {
      setHoveredIndex(null);
      setHoveredBack(true);
      setDragAimAngle(Math.round(hit.angleDeg));
    } else {
      setHoveredIndex(null);
      setHoveredBack(false);
      setDragAimAngle(null);
    }

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore capture failures in non-pointer/jsdom environments.
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    const dx = pt.x - CX;
    const dy = pt.y - CY;

    const hit = hitTestRadialPoint(dx, dy, INNER_R, OUTER_R, sectors, parentSector);

    if (isDragging) {
      if (pointerDownPosRef.current) {
        const moved = Math.hypot(
          pt.x - pointerDownPosRef.current.x,
          pt.y - pointerDownPosRef.current.y,
        );
        if (moved >= 14) {
          dragMovedRef.current = true;
        }
      }

      setTrailPoints((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 5) {
          return prev;
        }
        return [...prev.slice(-48), pt];
      });

      if (hit.zone === 'wedge') {
        setHoveredIndex(hit.index);
        setHoveredBack(false);
        setDragAimAngle(Math.round(hit.angleDeg));
      } else if (hit.zone === 'back') {
        setHoveredIndex(null);
        setHoveredBack(true);
        setDragAimAngle(Math.round(hit.angleDeg));
      } else {
        setHoveredIndex(null);
        setHoveredBack(false);
        setDragAimAngle(null);
      }
      return;
    }

    if (hit.withinRing && hit.zone === 'wedge') {
      setHoveredIndex(hit.index);
      setHoveredBack(false);
    } else if (hit.withinRing && hit.zone === 'back') {
      setHoveredIndex(null);
      setHoveredBack(true);
    } else {
      setHoveredIndex(null);
      setHoveredBack(false);
    }
  };

  const finishGesture = (clientX: number, clientY: number) => {
    if (!isDragging) return;
    const wasRealDrag = dragMovedRef.current;
    setIsDragging(false);
    setTrailPoints([]);
    setDragAimAngle(null);
    pointerDownPosRef.current = null;
    dragMovedRef.current = false;

    if (!wasRealDrag) {
      return;
    }

    suppressNextClickRef.current = true;
    const pt = toSvgCoords(clientX, clientY);
    const hit = hitTestRadialPoint(
      pt.x - CX,
      pt.y - CY,
      INNER_R,
      OUTER_R,
      sectors,
      parentSector,
    );

    if (hit.zone === 'back' && canGoBack) {
      onGoBack?.('gesture');
    } else if (hit.zone === 'wedge' && items[hit.index]) {
      onSelectWedge?.(items[hit.index]!, {
        method: 'gesture',
        angleDeg: Math.round(hit.angleDeg),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    finishGesture(e.clientX, e.clientY);
  };

  const handlePointerLeave = () => {
    if (!isDragging) {
      setHoveredIndex(null);
      setHoveredBack(false);
    }
  };

  const handleWedgeClick = (item: WedgeItem, centerAngle: number) => {
    if (!interactive) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onSelectWedge?.(item, {
      method: 'click',
      angleDeg: Math.round(normalizeAngle(centerAngle)),
    });
  };

  const handleBackClick = () => {
    if (!interactive || !canGoBack) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onGoBack?.('click');
  };

  const trailPolyline =
    trailPoints.length >= 2
      ? trailPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : '';
  const trailEnd = trailPoints[trailPoints.length - 1];
  const centerGradId = `kd-center-grad-${theme.id}-${compact ? 'sm' : 'lg'}`;
  const glowFilterId = `kd-trail-glow-${theme.id}-${compact ? 'sm' : 'lg'}`;

  return (
    <svg
      ref={svgRef}
      data-testid={testId}
      viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
      role="group"
      aria-label={`Kando radial pie menu: ${centerName}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className={`select-none touch-none ${
        compact ? 'w-full max-w-[230px] h-auto' : 'w-full max-w-[440px] h-auto'
      } ${interactive ? 'cursor-crosshair' : ''}`}
    >
      <defs>
        <radialGradient id={centerGradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor={theme.centerFillStart} />
          <stop offset="100%" stopColor={theme.centerFillEnd} />
        </radialGradient>
        <filter id={glowFilterId} x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer compass guides */}
      {!compact && (
        <g pointerEvents="none" opacity={0.85}>
          <circle
            cx={CX}
            cy={CY}
            r={204}
            fill="none"
            stroke={theme.stageGridStroke}
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <circle
            cx={CX}
            cy={CY}
            r={182}
            fill={theme.ringTrackFill}
            stroke={theme.ringTrackStroke}
            strokeWidth="1.25"
          />
          {[0, 90, 180, 270].map((deg) => {
            const p1 = polarToCartesian(CX, CY, 194, deg);
            const p2 = polarToCartesian(CX, CY, 206, deg);
            const pText = polarToCartesian(CX, CY, 217, deg);
            return (
              <g key={deg}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={theme.stageGridStroke}
                  strokeWidth="1.5"
                />
                <text
                  x={pText.x}
                  y={pText.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={theme.subLabelColor}
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                  opacity={0.75}
                >
                  {deg}°
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Parent Back-Navigation Sector inside Submenus */}
      {parentSector && canGoBack && (
        <g
          role="button"
          tabIndex={interactive ? 0 : -1}
          aria-label="Back to parent menu"
          data-wedge-role="back"
          onClick={handleBackClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleBackClick();
            }
          }}
          className={interactive ? 'cursor-pointer' : ''}
        >
          <path
            d={describeAnnularSectorPath(
              CX,
              CY,
              INNER_R,
              hoveredBack ? HOVER_OUTER_R - 4 : OUTER_R - 6,
              parentSector.start,
              parentSector.end,
              2.2,
            )}
            fill={hoveredBack ? theme.wedgeHoverFill : theme.backWedgeFill}
            stroke={hoveredBack ? theme.trailColor : theme.wedgeStroke}
            strokeWidth={hoveredBack ? 2 : 1.25}
            strokeDasharray="6 4"
            className="kd-wedge-path"
          />
          {(() => {
            const pos = polarToCartesian(CX, CY, (INNER_R + OUTER_R) * 0.5, parentSector.center);
            return (
              <g pointerEvents="none">
                <text
                  x={pos.x}
                  y={pos.y - 7}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={hoveredBack && theme.id === 'minimal-mono' ? '#111113' : theme.labelColor}
                  fontSize={compact ? '15' : '18'}
                >
                  ↩
                </text>
                <text
                  x={pos.x}
                  y={pos.y + 12}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={hoveredBack && theme.id === 'minimal-mono' ? '#18181b' : theme.subLabelColor}
                  fontSize={compact ? '9.5' : '11'}
                  fontWeight="700"
                >
                  Back
                </text>
              </g>
            );
          })()}
        </g>
      )}

      {/* Radial Menu Wedges */}
      {sectors.map((sector) => {
        const item = items[sector.index];
        if (!item) return null;

        const isActive = hoveredIndex === sector.index || selectedWedgeId === item.id;
        const accent = item.accentColor ?? theme.defaultAccent;
        const outerRadius = isActive ? HOVER_OUTER_R : OUTER_R;
        const wedgePath = describeAnnularSectorPath(
          CX,
          CY,
          INNER_R,
          outerRadius,
          sector.start,
          sector.end,
          items.length > 1 ? 1.8 : 0,
        );
        const rimPath = describeAnnularSectorPath(
          CX,
          CY,
          isActive ? HOVER_OUTER_R - 8 : ACCENT_RIM_INNER,
          isActive ? HOVER_OUTER_R : ACCENT_RIM_OUTER,
          sector.start,
          sector.end,
          items.length > 1 ? 2.4 : 0,
        );

        const labelRadius = compact ? 122 : 122;
        const labelPos = polarToCartesian(CX, CY, labelRadius, sector.center);
        const activeOnLightHighlight =
          isActive && (theme.id === 'minimal-mono' || theme.id === 'warm-parchment');
        const primaryText = activeOnLightHighlight
          ? theme.id === 'minimal-mono'
            ? '#111113'
            : '#fffbeb'
          : theme.labelColor;
        const secondaryText = activeOnLightHighlight
          ? theme.id === 'minimal-mono'
            ? '#3f3f46'
            : '#fef3c7'
          : theme.subLabelColor;

        return (
          <g
            key={item.id}
            role="button"
            tabIndex={interactive ? 0 : -1}
            aria-label={`${item.name} (${item.kind})`}
            data-wedge-id={item.id}
            onClick={() => handleWedgeClick(item, sector.center)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleWedgeClick(item, sector.center);
              }
            }}
            className={interactive ? 'cursor-pointer' : ''}
          >
            <path
              d={wedgePath}
              fill={isActive ? theme.wedgeHoverFill : theme.wedgeFill}
              stroke={isActive ? accent : theme.wedgeStroke}
              strokeWidth={isActive ? 2.25 : 1.25}
              className="kd-wedge-path"
            />
            <path
              d={rimPath}
              fill={accent}
              opacity={isActive ? 1 : 0.78}
              pointerEvents="none"
            />

            <g pointerEvents="none">
              <text
                x={labelPos.x}
                y={labelPos.y - (compact ? 7 : 11)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={compact ? '18' : '22'}
              >
                {item.icon}
              </text>
              <text
                x={labelPos.x}
                y={labelPos.y + (compact ? 11 : 11)}
                textAnchor="middle"
                dominantBaseline="central"
                fill={primaryText}
                fontSize={compact ? '10' : '11.5'}
                fontWeight="700"
              >
                {truncateLabel(item.name, compact ? 10 : 14)}
              </text>
              {!compact && (
                <text
                  x={labelPos.x}
                  y={labelPos.y + 26}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={secondaryText}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="ui-monospace, monospace"
                >
                  {item.kind === 'submenu'
                    ? `${item.children?.length ?? 0} SUB ›`
                    : getActionKindShortCode(item.kind)}
                  {item.quickSelectKey ? ` · ${item.quickSelectKey.toUpperCase()}` : ''}
                </text>
              )}
            </g>
          </g>
        );
      })}

      {/* Empty ring state */}
      {items.length === 0 && (
        <text
          x={CX}
          y={CY - 108}
          textAnchor="middle"
          fill={theme.subLabelColor}
          fontSize="12"
          fontWeight="600"
          pointerEvents="none"
        >
          Empty ring — add wedges in Menu Editor
        </text>
      )}

      {/* Marking-Menu Gesture Trail Line */}
      {isDragging && trailPolyline && (
        <g pointerEvents="none" data-testid="kd-gesture-trail">
          <polyline
            points={trailPolyline}
            fill="none"
            stroke={theme.trailGlow}
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowFilterId})`}
          />
          <polyline
            points={trailPolyline}
            fill="none"
            stroke={theme.trailColor}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {trailEnd && (
            <>
              <line
                x1={CX}
                y1={CY}
                x2={trailEnd.x}
                y2={trailEnd.y}
                stroke={theme.trailColor}
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity={0.55}
              />
              <circle
                cx={trailEnd.x}
                cy={trailEnd.y}
                r="6.5"
                fill={theme.trailColor}
                stroke="#ffffff"
                strokeWidth="2"
              />
            </>
          )}
        </g>
      )}

      {/* Center Hub / Breadcrumb Back-Navigation Medallion */}
      <g
        role="button"
        tabIndex={interactive && canGoBack ? 0 : -1}
        aria-label={canGoBack ? `Return from ${centerName} to parent menu` : `${centerName} center hub`}
        data-testid={testId ? 'kd-radial-center' : undefined}
        onClick={handleBackClick}
        onKeyDown={(e) => {
          if (canGoBack && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            handleBackClick();
          }
        }}
        className={interactive && canGoBack ? 'cursor-pointer' : ''}
      >
        <circle
          cx={CX}
          cy={CY}
          r={CENTER_R + 4}
          fill="none"
          stroke={theme.trailColor}
          strokeOpacity={isDragging ? 0.85 : 0.32}
          strokeWidth={isDragging ? 2.5 : 1.5}
          className={!compact ? 'kd-center-pulse' : ''}
        />
        <circle
          cx={CX}
          cy={CY}
          r={CENTER_R}
          fill={`url(#${centerGradId})`}
          stroke={theme.centerStroke}
          strokeWidth="2.5"
        />
        <text
          x={CX}
          y={CY - (compact ? 6 : 10)}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={compact ? '20' : '24'}
          pointerEvents="none"
        >
          {centerIcon}
        </text>
        <text
          x={CX}
          y={CY + (compact ? 14 : 13)}
          textAnchor="middle"
          dominantBaseline="central"
          fill={theme.centerTextColor}
          fontSize={compact ? '9.5' : '11'}
          fontWeight="700"
          pointerEvents="none"
        >
          {truncateLabel(centerName, compact ? 11 : 14)}
        </text>
        {!compact && (
          <text
            x={CX}
            y={CY + 28}
            textAnchor="middle"
            dominantBaseline="central"
            fill={theme.centerTextColor}
            opacity={0.82}
            fontSize="9"
            fontFamily="ui-monospace, monospace"
            pointerEvents="none"
          >
            {dragAimAngle !== null
              ? `${dragAimAngle}°`
              : canGoBack
                ? '← Parent'
                : centerSubtext || 'Drag out'}
          </text>
        )}
      </g>
    </svg>
  );
}
