export type InventoryDestination = { href: string; label: string; exact?: boolean };

export const INVENTORY_OPS: readonly InventoryDestination[] = [
  { href: '/inventario', label: 'Existencias', exact: true },
  { href: '/inventario/entrada', label: 'Registrar entrada' },
  { href: '/inventario/pendientes', label: 'Entradas sin costo' },
];

export const INVENTORY_CATALOG: readonly InventoryDestination[] = [
  { href: '/inventario/nueva', label: 'Nueva refacción' },
];

export function isInventoryDestination(pathname: string | null, href: string, exact?: boolean) {
  return pathname === href || (!exact && Boolean(pathname?.startsWith(`${href}/`)));
}

export function currentInventorySection(pathname: string | null) {
  const current = [...INVENTORY_OPS, ...INVENTORY_CATALOG].find((link) =>
    isInventoryDestination(pathname, link.href, link.exact));
  return current ?? { href: '', label: 'Inventario' };
}
