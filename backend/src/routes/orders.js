import { Router } from 'express';
import { getSupabaseClient } from '../db/supabase.js';
import { ApiError } from '../lib/ApiError.js';
import {
  buildMessage,
  buildWhatsappUrl,
  parseOrderRequest,
  priceItems,
  todayWIB,
  validationError,
} from '../lib/order.js';
import { rateLimit } from '../middleware/rateLimit.js';

const WA_NUMBER_PATTERN = /^[1-9]\d{7,14}$/;

export function createOrdersRouter({
  getClient = getSupabaseClient,
  getWaNumber = () => process.env.WA_NUMBER,
  today = () => todayWIB(),
  limiter = rateLimit({ limit: 20, message: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.' }),
} = {}) {
  const router = Router();

  router.post('/whatsapp-link', limiter, async (req, res, next) => {
    try {
      const waNumber = getWaNumber();
      if (!waNumber || !WA_NUMBER_PATTERN.test(waNumber)) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Layanan pemesanan belum dikonfigurasi.');
      }

      const { order, details } = parseOrderRequest(req.body, today());

      let lines = [];
      if (order.items?.length) {
        const { data, error } = await getClient()
          .from('menus')
          .select('slug,name,price,unit,min_qty,is_available')
          .in('slug', order.items.map((item) => item.slug));
        if (error) {
          throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Data menu belum dapat diakses.');
        }
        lines = priceItems(order.items, data ?? [], details);
      }

      if (details.length) throw validationError(details);

      const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
      const message = buildMessage({ lines, total, order });

      return res.json({
        data: {
          summary: {
            customerName: order.customerName,
            items: lines.map(({ slug, name, quantity, unitPrice, subtotal }) => ({ slug, name, quantity, unitPrice, subtotal })),
            eventDate: order.eventDate,
            eventTime: order.eventTime,
            fulfillment: order.fulfillment,
            estimatedTotal: total,
            currency: 'IDR',
          },
          message,
          whatsappUrl: buildWhatsappUrl(waNumber, message),
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createOrdersRouter();
