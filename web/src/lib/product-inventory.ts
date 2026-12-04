import type { Payload } from 'payload'

const asCount = (value: unknown) => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return null
}

/** Quantité proposable : stock inventaire moins les retenues non expirées des autres commandes. */
export const sellableAfterHolds = (inventory: number, heldByOthers: number) => {
  if (!Number.isSafeInteger(inventory) || inventory < 0) return null
  if (!Number.isSafeInteger(heldByOthers) || heldByOthers < 0) return null
  const sellable = inventory - heldByOthers
  return sellable < 0 ? 0 : sellable
}

export async function getProductStocks(payload: Payload, productIds: number[]) {
  if (!productIds.length) return new Map<number, number>()
  const { rows } = await payload.db.pool.query<{ product_id: number; stock: number }>(
    'SELECT product_id, stock FROM product_inventory WHERE product_id = ANY($1::int[])', [productIds],
  )
  return new Map(rows.map(({ product_id, stock }) => [product_id, stock]))
}

export async function getSellableProductStocks(payload: Payload, productIds: number[]) {
  if (!productIds.length) return new Map<number, number>()
  const { rows } = await payload.db.pool.query<{ product_id: number; inventory: unknown; held: unknown }>(
    `SELECT p.id AS product_id,
            COALESCE(i.stock, p.stock)::int AS inventory,
            COALESCE(h.held, 0)::int AS held
     FROM products p
     LEFT JOIN product_inventory i ON i.product_id = p.id
     LEFT JOIN (
       SELECT product_id, SUM(quantity) AS held
       FROM kit_stock_holds
       WHERE released_at IS NULL
         AND held_until > NOW()
       GROUP BY product_id
     ) h ON h.product_id = p.id
     WHERE p.id = ANY($1::int[])`,
    [productIds],
  )
  const stocks = new Map<number, number>()
  for (const row of rows) {
    const inventory = asCount(row.inventory)
    const held = asCount(row.held)
    if (inventory === null || held === null) continue
    const sellable = sellableAfterHolds(inventory, held)
    if (sellable !== null) stocks.set(row.product_id, sellable)
  }
  return stocks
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
      'SELECT stock FROM product_inventory WHERE product_id = $1 FOR UPDATE', [productId],
    )
    const held = await client.query<{ held: number | string }>(
      `SELECT COALESCE(SUM(quantity), 0)::int AS held
       FROM kit_stock_holds
       WHERE product_id = $1
         AND released_at IS NULL
         AND held_until > NOW()`,
      [productId],
    )
    const next = (inventory?.stock ?? Number(product.stock ?? 0)) + delta
    const reserved = Number(held.rows[0]?.held ?? 0)
    if (next < 0 || next < reserved) throw new Error('La quantité dépasse le stock disponible.')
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
