import { medusaIntegrationTestRunner } from '@medusajs/test-utils'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import seed from '../../src/scripts/seed'

jest.setTimeout(180_000)

medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: 'true' },
  testSuite: ({ api, getContainer }) => {
    it('persists one confirmed three-kitchen order group, isolates vendor reads and replays safely', async () => {
      const container = getContainer()
      await seed({ container } as any)
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const payment = container.resolve(Modules.PAYMENT)
      const { data: [key] } = await query.graph({ entity: 'api_key', fields: ['token'], filters: { type: 'publishable', title: 'Food Hall QR' } })
      const headers = { 'x-publishable-api-key': key.token }
      const { data: [region] } = await query.graph({ entity: 'region', fields: ['id'], filters: { name: 'UAE Food Hall' } })
      const { data: sellers } = await query.graph({ entity: 'seller', fields: ['id', 'email'], filters: { email: ['ember@hall.example', 'squeeze@hall.example', 'crumb@hall.example'] } })
      const { data: offers } = await query.graph({ entity: 'offer', fields: ['id', 'seller_id'], filters: { seller_id: sellers.map(s => s.id) } })
      expect(offers).toHaveLength(3)
      const created = await api.post('/store/carts', { region_id: region.id, shipping_address: { country_code: 'ae', city: 'Dubai', address_1: 'Fictional Table 12', first_name: 'Guest', last_name: 'Pilot' } }, { headers })
      const cartId = created.data.cart.id
      for (const offer of offers) await api.post(`/store/carts/${cartId}/line-items`, { offer_id: offer.id, quantity: 1 }, { headers })
      const shipping = await api.get(`/store/shipping-options?cart_id=${cartId}`, { headers })
      const options = Object.values(shipping.data.shipping_options).flat() as { id: string }[]
      expect(options).toHaveLength(3)
      for (const option of options) {
        await api.post(`/store/carts/${cartId}/shipping-methods`, { option_id: option.id }, { headers })
      }
      const collection = await api.post('/store/payment-collections', { cart_id: cartId }, { headers })
      const collectionId = collection.data.payment_collection.id
      const sessionResult = await api.post(`/store/payment-collections/${collectionId}/payment-sessions`, { provider_id: 'pp_system_default' }, { headers })
      const sessionId = sessionResult.data.payment_collection.payment_sessions[0].id
      const unpaid = await api.post(`/store/carts/${cartId}/complete`, {}, { headers, validateStatus: () => true })
      expect(unpaid.status).toBeGreaterThanOrEqual(400)
      expect(JSON.stringify(unpaid.data)).toContain('PAYMENT_NOT_CONFIRMED')
      const before = await query.graph({ entity: 'order_group', fields: ['id'], filters: { cart_id: cartId } })
      expect(before.data).toHaveLength(0)
      // Trusted test-server action simulates the provider confirmation boundary.
      // This is not proof of a Tap webhook or real payment integration.
      const authorized = await payment.authorizePaymentSession(sessionId, {})
      expect(authorized).toBeTruthy()
      await payment.capturePayment({ payment_id: authorized!.id })
      const completed = await api.post(`/store/carts/${cartId}/complete`, {}, { headers })
      expect(completed.data.type).toBe('order_group')
      const groupId = completed.data.order_group.id
      const { data: [group] } = await query.graph({ entity: 'order_group', fields: ['id', 'orders.id', 'orders.items.*', 'orders.items.detail.*', 'orders.summary.*', 'orders.seller.id', 'orders.total'], filters: { id: groupId } })
      expect(group.orders).toHaveLength(3)
      expect(new Set(group.orders!.map(o => o!.seller!.id)).size).toBe(3)
      expect(group.orders!.every(o => o!.items!.length === 1)).toBe(true)
      expect(group.orders!.reduce((sum, o) => sum + o!.items!.reduce((subtotal, item) => subtotal + Number(item!.unit_price) * Number(item!.detail!.quantity), 0), 0)).toBe(88)
      expect(Number(completed.data.order_group.total)).toBe(88)
      const replay = await api.post(`/store/carts/${cartId}/complete`, {}, { headers })
      expect(replay.data.order_group.id).toBe(groupId)
      const concurrent = await Promise.all([api.post(`/store/carts/${cartId}/complete`, {}, { headers }), api.post(`/store/carts/${cartId}/complete`, {}, { headers })])
      expect(concurrent.map(response => response.data.order_group.id)).toEqual([groupId, groupId])
      const after = await query.graph({ entity: 'order_group', fields: ['id', 'orders.id'], filters: { cart_id: cartId } })
      expect(after.data).toHaveLength(1)
      expect(after.data[0].orders).toHaveLength(3)
      const seller = sellers.find(s => s.email === 'ember@hall.example')!
      const login = await api.post('/auth/member/emailpass', { email: seller.email, password: process.env.HALL_DEMO_PASSWORD })
      const vendorHeaders = { authorization: `Bearer ${login.data.token}`, 'x-seller-id': seller.id }
      const mine = await api.get('/vendor/orders', { headers: vendorHeaders })
      expect(mine.data.orders).toHaveLength(1)
      const foreign = group.orders!.find(o => o!.seller!.id !== seller.id)!
      const denied = await api.get(`/vendor/orders/${foreign.id}`, { headers: vendorHeaders, validateStatus: () => true })
      expect([403, 404]).toContain(denied.status)
      const forgedContext = await api.get('/vendor/orders', { headers: { ...vendorHeaders, 'x-seller-id': foreign.seller!.id }, validateStatus: () => true })
      expect([400, 403, 404]).toContain(forgedContext.status)
      expect(forgedContext.data.orders).toBeUndefined()
      const { data: [ownProduct] } = await query.graph({ entity: 'product', fields: ['id'], filters: { handle: 'ember-signature' } })
      const ownMenu = await api.get(`/vendor/products/${ownProduct.id}`, { headers: vendorHeaders })
      expect(ownMenu.data.product.id).toBe(ownProduct.id)
      const { data: [otherProduct] } = await query.graph({ entity: 'product', fields: ['id'], filters: { handle: 'crumb-signature' } })
      const foreignMenu = await api.get(`/vendor/products/${otherProduct.id}`, { headers: vendorHeaders, validateStatus: () => true })
      expect([403, 404]).toContain(foreignMenu.status)
      const foreignEdit = await api.post(`/vendor/products/${otherProduct.id}`, { title: 'Unauthorized edit' }, { headers: vendorHeaders, validateStatus: () => true })
      expect([403, 404]).toContain(foreignEdit.status)
      // Verify shared capture supports a vendor-sized refund. Attribution and
      // immutable settlement postings remain project Phase 10 responsibilities.
      const refunded = await payment.refundPayment({ payment_id: authorized!.id, amount: 28 })
      expect(refunded.refunds).toHaveLength(1)
      expect(Number(refunded.refunds![0].amount)).toBe(28)
      expect(Number(refunded.amount)).toBe(88)
      expect(Number(refunded.captures![0].amount) - Number(refunded.refunds![0].amount)).toBe(60)
    })
  },
})
