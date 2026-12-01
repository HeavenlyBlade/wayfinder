/**
 * routeSnapping.js
 * 
 * Route snapping logic to keep the chevron centered on the navigation path.
 * Projects the user's GPS position onto the active route segment and returns
 * the snapped position if within tolerance, otherwise returns the raw position.
 */

import { distanceTo } from './arMath';

/**
 * Calculate the perpendicular distance from a point to a line segment
 * and return the closest point on the segment.
 * 
 * @param {Object} point - {lat, lng} user position
 * @param {Object} segStart - {lat, lng} segment start
 * @param {Object} segEnd - {lat, lng} segment end
 * @returns {Object} {snappedLat, snappedLng, distance, t}
 */
function projectPointToSegment(point, segStart, segEnd) {
  // Vector from segment start to end
  const dx = segEnd.lng - segStart.lng;
  const dy = segEnd.lat - segStart.lat;
  
  // Vector from segment start to point
  const px = point.lng - segStart.lng;
  const py = point.lat - segStart.lat;
  
  // Length squared of segment
  const lenSq = dx * dx + dy * dy;
  
  // Handle degenerate case (segment is a point)
  if (lenSq < 0.00000001) {
    return {
      snappedLat: segStart.lat,
      snappedLng: segStart.lng,
      distance: distanceTo(point.lat, point.lng, segStart.lat, segStart.lng),
      t: 0,
    };
  }
  
  // Project point onto infinite line through segment
  // t = dot(AP, AB) / dot(AB, AB)
  let t = (px * dx + py * dy) / lenSq;
  
  // Clamp t to [0, 1] to constrain to segment
  t = Math.max(0, Math.min(1, t));
  
  // Calculate snapped position
  const snappedLat = segStart.lat + t * dy;
  const snappedLng = segStart.lng + t * dx;
  
  // Calculate perpendicular distance
  const distance = distanceTo(point.lat, point.lng, snappedLat, snappedLng);
  
  return { snappedLat, snappedLng, distance, t };
}

/**
 * Snap user position to the active route segment if within tolerance.
 * 
 * @param {Object} userPos - {lat, lng} current GPS position
 * @param {Array} waypoints - Array of route waypoints [{lat, lng}, ...]
 * @param {number} activeSegmentIndex - Index of current segment in waypoints
 * @param {number} tolerance - Maximum distance (meters) to snap (default 15m)
 * @returns {Object} {lat, lng, snapped: boolean}
 */
export function snapToRoute(userPos, waypoints, activeSegmentIndex, tolerance = 15) {
  // Guard: no route or invalid position
  if (!userPos || !waypoints || waypoints.length < 2) {
    return { lat: userPos?.lat ?? 0, lng: userPos?.lng ?? 0, snapped: false };
  }
  
  // Guard: invalid segment index
  if (activeSegmentIndex < 0 || activeSegmentIndex >= waypoints.length - 1) {
    return { lat: userPos.lat, lng: userPos.lng, snapped: false };
  }
  
  // Get active segment
  const segStart = waypoints[activeSegmentIndex];
  const segEnd = waypoints[activeSegmentIndex + 1];
  
  // Project user position onto segment
  const { snappedLat, snappedLng, distance } = projectPointToSegment(
    userPos,
    segStart,
    segEnd
  );
  
  // If within tolerance, return snapped position
  if (distance <= tolerance) {
    return {
      lat: snappedLat,
      lng: snappedLng,
      snapped: true,
    };
  }
  
  // Otherwise return original position (user is legitimately off-path)
  return {
    lat: userPos.lat,
    lng: userPos.lng,
    snapped: false,
  };
}

/**
 * Find the nearest segment in the route to the user position.
 * Useful for initial route matching or recovery after GPS loss.
 * 
 * @param {Object} userPos - {lat, lng} current GPS position
 * @param {Array} waypoints - Array of route waypoints
 * @returns {number} Index of nearest segment
 */
export function findNearestSegment(userPos, waypoints) {
  if (!userPos || !waypoints || waypoints.length < 2) return 0;
  
  let nearestIdx = 0;
  let nearestDist = Infinity;
  
  for (let i = 0; i < waypoints.length - 1; i++) {
    const { distance } = projectPointToSegment(userPos, waypoints[i], waypoints[i + 1]);
    if (distance < nearestDist) {
      nearestDist = distance;
      nearestIdx = i;
    }
  }
  
  return nearestIdx;
}
