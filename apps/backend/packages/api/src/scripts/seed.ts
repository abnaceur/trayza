import { seedMenu } from "./seed-menu";
import { seedVenue } from "./seed-venue";
import { seedHallAccess } from "./seed-hall-access";
import type { ExecArgs } from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import { ProductStatus } from '@mercurjs/types'
import {
  approveSellerWorkflow, createOffersWorkflow, createProductsWorkflow,
  createSellerAccountWorkflow, createSellerShippingOptionsWorkflow,
  createSellerStockLocationsWorkflow,
} from '@mercurjs/core/workflows'
import {
  createApiKeysWorkflow, createLocationFulfillmentSetWorkflow,
  createRegionsWorkflow, createSalesChannelsWorkflow, createServiceZonesWorkflow,
  createShippingProfilesWorkflow, createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow, linkSalesChannelsToStockLocationWorkflow,
  updateStoresWorkflow,
} from '@medusajs/medusa/core-flows'

// Fictional local fixtures. No externally hosted assets or hard-coded credentials.
export const vendors = [
  { slug: 'ember', name: 'Ember Kitchen', ar: 'مطبخ إمبر', item: 'Ember smash burger', itemAr: 'برغر إمبر', amount: 4200 },
  { slug: 'squeeze', name: 'Squeeze', ar: 'سكويز', item: 'Fresh orange juice', itemAr: 'عصير برتقال طازج', amount: 1800 },
  { slug: 'crumb', name: 'Crumb & Cream', ar: 'كرامب وكريم', item: 'Pistachio cheesecake', itemAr: 'تشيز كيك بالفستق', amount: 2800 },
  { slug: 'rice', name: 'Rice House', ar: 'بيت الأرز', item: 'Miso mushroom bowl', itemAr: 'طبق أرز بالفطر والميسو', amount: 3800 },
]

export default async function seed({ container }: ExecArgs) {
  if (process.env.NODE_ENV === 'production' || !process.env.HALL_DEMO_PASSWORD) {
    throw new Error('Seed requires a non-production environment and HALL_DEMO_PASSWORD')
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const storeService = container.resolve(Modules.STORE)
  const salesService = container.resolve(Modules.SALES_CHANNEL)
  const [store] = await storeService.listStores()
  let [channel] = await salesService.listSalesChannels({ name: 'Food Hall QR' })
  if (!channel) {
    const { result } = await createSalesChannelsWorkflow(container).run({ input: { salesChannelsData: [{ name: 'Food Hall QR' }] } })
    channel = result[0]
  }
  await updateStoresWorkflow(container).run({ input: {
    selector: { id: store.id }, update: {
      name: 'The Courtyard — fictional pilot venue', default_sales_channel_id: channel.id,
      supported_currencies: [{ currency_code: 'aed', is_default: true }],
    },
  } })
  let [region] = await container.resolve(Modules.REGION).listRegions({ name: 'UAE Food Hall' })
  if (!region) {
    const { result } = await createRegionsWorkflow(container).run({ input: { regions: [{
      name: 'UAE Food Hall', currency_code: 'aed', countries: ['ae'], payment_providers: ['pp_system_default'],
    }] } })
    region = result[0]
  }
  const tax = container.resolve(Modules.TAX)
  if (!(await tax.listTaxRegions({ country_code: 'ae' })).length) {
    await createTaxRegionsWorkflow(container).run({ input: [{ country_code: 'ae', provider_id: 'tp_system' }] })
  }
  const { data: keys } = await query.graph({ entity: 'api_key', fields: ['id'], filters: { type: 'publishable', title: 'Food Hall QR' } })
  if (!keys.length) {
    const { result: [key] } = await createApiKeysWorkflow(container).run({ input: { api_keys: [{ title: 'Food Hall QR', type: 'publishable', created_by: '' }] } })
    await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } })
  }
  let [profile] = await container.resolve(Modules.FULFILLMENT).listShippingProfiles({ type: 'default' })
  if (!profile) {
    const { result } = await createShippingProfilesWorkflow(container).run({ input: { data: [{ name: 'Food Hall Fulfillment', type: 'default' }] } })
    profile = result[0]
  }
  for (const vendor of vendors) {
    const email = `${vendor.slug}@hall.example`
    const { data: existing } = await query.graph({ entity: 'seller', fields: ['id'], filters: { email } })
    if (existing.length) continue
    const auth = container.resolve(Modules.AUTH)
    const registered = await auth.register('emailpass', { body: { email, password: process.env.HALL_DEMO_PASSWORD } })
    if (!registered.success || !registered.authIdentity) throw new Error(`Unable to create fixture identity: ${vendor.slug}`)
    const { result: seller } = await createSellerAccountWorkflow(container).run({ input: {
      auth_identity_id: registered.authIdentity.id, member_email: email, first_name: vendor.name, last_name: 'Demo',
      seller: { name: vendor.name, email, currency_code: 'aed', description: `${vendor.ar} — fictional pilot kitchen` },
    } })
    await approveSellerWorkflow(container).run({ input: { seller_id: seller.id } })
    const { data: members } = await query.graph({ entity: 'member', fields: ['id'], filters: { email } })
    const memberId = members[0].id
    const { result: [location] } = await createSellerStockLocationsWorkflow(container).run({ input: {
      seller_id: seller.id, locations: [{ name: `${vendor.name} kitchen`, address: { city: 'Dubai', country_code: 'ae', address_1: 'Fictional Courtyard' } }],
    } })
    await link.create({ [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_provider_id: 'manual_manual' } })
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: [channel.id] } })
    await createLocationFulfillmentSetWorkflow(container).run({ input: { location_id: location.id, fulfillment_set_data: { name: `${vendor.name} service`, type: 'shipping' } } })
    const { data: [withSet] } = await query.graph({ entity: 'stock_location', fields: ['id', 'fulfillment_sets.id'], filters: { id: location.id } })
    const { result: [zone] } = await createServiceZonesWorkflow(container).run({ input: { data: [{
      fulfillment_set_id: withSet.fulfillment_sets![0]!.id, name: `${vendor.name} tables`, geo_zones: [{ country_code: 'ae', type: 'country' }],
    }] } })
    await createSellerShippingOptionsWorkflow(container).run({ input: { seller_id: seller.id, shipping_options: [{
      name: `${vendor.name} table service`, price_type: 'flat', provider_id: 'manual_manual', service_zone_id: zone.id,
      shipping_profile_id: profile.id, type: { label: 'Table delivery', description: 'Within the food hall', code: 'table' },
      prices: [{ currency_code: 'aed', amount: 0 }, { region_id: region.id, amount: 0 }],
      rules: [{ attribute: 'enabled_in_store', value: 'true', operator: 'eq' }, { attribute: 'is_return', value: 'false', operator: 'eq' }],
    }] } })
    await createProductsWorkflow(container).run({ input: { created_by: memberId, products: [{
      title: vendor.item, handle: `${vendor.slug}-signature`, description: vendor.itemAr, status: ProductStatus.PUBLISHED,
      variants: [{ title: 'Regular', sku: `${vendor.slug}-regular`, options: {} }],
    }] } })
    const { data: [product] } = await query.graph({ entity: 'product', fields: ['id', 'variants.id'], filters: { handle: `${vendor.slug}-signature` } })
    // Eligibility is explicit. Workflow/API ownership guards still need Phase 3/5 tests.
    await link.create({ [Modules.PRODUCT]: { product_id: product.id }, seller: { seller_id: seller.id } })
    await createOffersWorkflow(container).run({ input: { offers: [{
      seller_id: seller.id, created_by: memberId, sku: `${vendor.slug}-signature`, variant_id: product.variants![0].id,
      shipping_profile_id: profile.id,
      // Framework boundary: these fixture amounts are exactly divisible by 100.
      // The project's financial ledger will use integer fils exclusively.
      prices: [{ currency_code: 'aed', amount: vendor.amount / 100 }],
      inventory_items: [{ sku: `${vendor.slug}-stock`, stock_levels: [{ location_id: location.id, stocked_quantity: 1000 }] }],
    }] } })
  }
  await seedHallAccess(container)
  await seedVenue(container)
  await seedMenu(container)
  container.resolve(ContainerRegistrationKeys.LOGGER).info('Four fictional UAE kitchens, bilingual menus and thirty tables seeded. Real merchant and tax decisions remain deployment requirements.')
}
