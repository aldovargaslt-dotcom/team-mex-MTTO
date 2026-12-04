export const MAINTENANCE_TYPES = {
  PREVENTIVE: {
    label: "Preventivo",
    color: "var(--preventivo)",
    className: "maintenance-type--preventive",
  },
  CORRECTIVE: {
    label: "Correctivo",
    color: "var(--correctivo)",
    className: "maintenance-type--corrective",
  },
  UNKNOWN: {
    label: "Sin clasificar",
    color: "var(--muted-foreground)",
    className: "maintenance-type--unknown",
  },
} as const;
export function maintenanceType(value: string | null | undefined) {
  return value === "PREVENTIVE" || value === "PREDICTIVO" || value === "PREVENTIVO"
    ? MAINTENANCE_TYPES.PREVENTIVE
    : value === "CORRECTIVE" || value === "CORRECTIVO"
      ? MAINTENANCE_TYPES.CORRECTIVE
      : MAINTENANCE_TYPES.UNKNOWN;
}
