import type { Change, Point } from "./types";

function pointsEqual(a: Point, b: Point): boolean {
  return (
    a.category === b.category &&
    a.label === b.label &&
    a.statement === b.statement &&
    a.quote === b.quote &&
    (a.source ?? undefined) === (b.source ?? undefined) &&
    a.question === b.question &&
    a.priority === b.priority
  );
}

/**
 * Compute deterministic point-level changes between previousPoints and nextPoints.
 */
export function computePointChanges(
  previousPoints: Point[],
  nextPoints: Point[]
): Change[] {
  const prevById = new Map<string, Point>();
  for (const point of previousPoints) {
    prevById.set(point.id, point);
  }

  const nextIds = new Set<string>();
  const changes: Change[] = [];

  for (const nextPoint of nextPoints) {
    nextIds.add(nextPoint.id);
    const prevPoint = prevById.get(nextPoint.id);

    if (!prevPoint) {
      changes.push({
        pointId: nextPoint.id,
        type: "added",
        after: nextPoint,
      });
    } else if (!pointsEqual(prevPoint, nextPoint)) {
      changes.push({
        pointId: nextPoint.id,
        type: "updated",
        before: prevPoint,
        after: nextPoint,
      });
    }
  }

  for (const prevPoint of previousPoints) {
    if (!nextIds.has(prevPoint.id)) {
      changes.push({
        pointId: prevPoint.id,
        type: "removed",
        before: prevPoint,
      });
    }
  }

  return changes;
}
