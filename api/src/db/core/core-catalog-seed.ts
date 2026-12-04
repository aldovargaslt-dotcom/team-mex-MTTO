/**
 * EWO-070. Catalogs seeded with the core schema (ADR-031 §8). Ids are stable
 * slugs so SQL written by hand stays readable. Sucursal ids match the auth
 * facility scopes; tipo de unidad and sistema follow the current catalogs.
 */
export const SUCURSALES = [
  { id: 'monterrey', nombre: 'Monterrey' },
  { id: 'matamoros', nombre: 'Matamoros' },
  { id: 'reynosa', nombre: 'Reynosa' },
  { id: 'coahuila', nombre: 'Coahuila' },
  { id: 'nuevo-laredo', nombre: 'Nuevo Laredo' },
  { id: 'tampico', nombre: 'Tampico' },
  { id: 'cd-victoria', nombre: 'CD Victoria' },
  { id: 'monclova', nombre: 'Monclova' },
  { id: 'linares', nombre: 'Linares' },
  { id: 'saltillo', nombre: 'Saltillo' },
] as const;

export const TIPOS_UNIDAD = [
  { id: 'stock', nombre: 'Stock' },
  { id: 'rutas', nombre: 'Rutas' },
  { id: 'camiones-3-y-media', nombre: 'Camiones 3 y media' },
] as const;

/** `sin-desglose` is a real row so every orden has a sistema and reports group it. */
export const SISTEMAS = [
  { id: 'motor', nombre: 'Motor', posicion: 1 },
  { id: 'frenos', nombre: 'Frenos', posicion: 2 },
  { id: 'suspension-direccion', nombre: 'Suspensión y dirección', posicion: 3 },
  { id: 'llantas', nombre: 'Llantas', posicion: 4 },
  { id: 'electrico', nombre: 'Eléctrico y luces', posicion: 5 },
  { id: 'carroceria', nombre: 'Carrocería e interiores', posicion: 6 },
  { id: 'sin-desglose', nombre: 'Sin desglose', posicion: 99 },
] as const;
