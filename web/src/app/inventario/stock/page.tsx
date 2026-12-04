import { redirect } from 'next/navigation';

/** Old address of Existencias; kept so saved links still work. */
export default function StockPage() {
  redirect('/inventario');
}
