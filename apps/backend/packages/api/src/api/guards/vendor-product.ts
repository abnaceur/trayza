import type { MedusaRequest, MedusaResponse, MedusaNextFunction } from '@medusajs/framework/http'
import { ContainerRegistrationKeys, MedusaError } from '@medusajs/framework/utils'

// Mercur's product eligibility does not enforce private restaurant menu edits.
// Guard product detail and every nested route on the server, including reads.
export async function requireVendorProduct(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction) {
  const sellerId = (req as MedusaRequest & { seller_context?: { seller_id: string } }).seller_context?.seller_id
  if (!sellerId) throw new MedusaError(MedusaError.Types.UNAUTHORIZED, 'Vendor session required')
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: 'product_seller', fields: ['product_id'],
    filters: { product_id: req.params.id, seller_id: sellerId },
  })
  if (!data.length) throw new MedusaError(MedusaError.Types.NOT_FOUND, 'Menu item not found')
  next()
}
