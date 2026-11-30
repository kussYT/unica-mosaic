import type { Payload } from 'payload'

export async function getProductStocks(payload: Payload, productIds: number[]) {
  if (!productIds.length) return new Map<number, number>()
  const { rows } = await payload.db.pool.query<{ product_id: number; stock: number }>(
    'SELECT product_id, stock FROM product_inventory WHERE product_id = ANY($1::int[])', [productIds],
  )
  return new Map(rows.map(({ product_id, stock }) => [product_id, stock]))
}

export async function adjustProductStock(payload: Payload, productId: number, delta: number) {
  if (!Number.isSafeInteger(delta) || delta === 0) throw new Error('Indiquez une quantité entière.')
  const client = await payload.db.pool.connect()
  try {
    await client.query('BEGIN')
    // Lock the published product so concurrent adjustments and unpublishing are serialized.
    const { rows: [product] } = await client.query<{ stock: string | null }>(
      "SELECT stock FROM products WHERE id = $1 AND _status = 'published' FOR UPDATE", [productId],
    )
    if (!product) throw new Error('Ce produit n’est plus publié.')
    const { rows: [inventory] } = await client.query<{ stock: number }>(
      'SELECT stock FROM product_inventory WHERE product_id = $1', [productId],
    )
    const next = (inventory?.stock ?? Number(product.stock ?? 0)) + delta
    if (next < 0) throw new Error('La quantité dépasse le stock disponible.')
    if (!Number.isInteger(next) || next > 2_147_483_647) throw new Error('Cette quantité dépasse le stock maximum.')
    await client.query(
      `INSERT INTO product_inventory (product_id, stock) VALUES ($1, $2)
       ON CONFLICT (product_id) DO UPDATE SET stock = EXCLUDED.stock`, [productId, next],
    )
    await client.query('COMMIT')
    return next
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
