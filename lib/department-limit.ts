export function departmentGuestLimit(event: {
  plusOneAllowed?: boolean | null;
  plusOneMax?: number | null;
}) {
  if (event.plusOneAllowed === false) return 1;
  const extra = typeof event.plusOneMax === "number" ? Math.max(0, event.plusOneMax) : 9;
  return extra + 1;
}
