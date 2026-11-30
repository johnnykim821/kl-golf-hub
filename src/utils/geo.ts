import type { GolfCourse, GolfCourseWithDistance, OriginPoint } from '../types';

/**
 * Haversine straight-line distance in kilometers between two GPS coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Computes exact distance from The Tropika Bukit Jalil and sorts courses nearest -> farthest.
 */
export function sortCoursesFromOrigin(
  origin: OriginPoint,
  courses: GolfCourse[],
): GolfCourseWithDistance[] {
  return courses
    .map((course) => ({
      ...course,
      distanceKm: haversineKm(origin.lat, origin.lng, course.lat, course.lng),
      rank: 0,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map((course, idx) => ({
      ...course,
      rank: idx + 1,
    }));
}
