import { db } from "@/lib/db";
import { departmentGuestLimit } from "@/lib/department-limit";

export { departmentGuestLimit };

export async function countDepartmentSeats(
  eventId: string,
  unitNumber: string,
  excludeRsvpId?: string
) {
  const rows = await db.rSVP.findMany({
    where: {
      eventId,
      unitNumber,
      status: "GOING",
      ...(excludeRsvpId ? { id: { not: excludeRsvpId } } : {}),
    },
    select: { plusOneCount: true },
  });
  return rows.reduce((sum, row) => sum + 1 + Math.max(0, row.plusOneCount), 0);
}
