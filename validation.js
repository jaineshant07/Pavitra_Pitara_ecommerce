const { z } = require('zod');

const mobileRegex = /^[6-9]\d{9}$/;
const pinRegex = /^\d{6}$/;

function normalizeMobile(val) {
  const digits = String(val || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

const createOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128),
  customerName: z.string().trim().min(2, 'Name is required').max(120),
  mobile: z
    .string()
    .transform(normalizeMobile)
    .refine((v) => mobileRegex.test(v), 'Enter a valid 10-digit Indian mobile number'),
  email: z
    .union([z.string().trim().email('Enter a valid email address').max(160), z.literal(''), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  address: z.string().trim().min(5, 'Full delivery address is required').max(500),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  pin: z.string().trim().regex(pinRegex, 'Enter a valid 6-digit PIN code'),
  note: z
    .union([z.string().trim().max(400), z.literal(''), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  items: z
    .array(
      z.object({
        sku: z.string().trim().min(2).max(32),
        quantity: z.number().int().min(1).max(20)
      })
    )
    .min(1, 'Select at least one kit')
    .max(20)
});

const trackOrderSchema = z.object({
  orderNumber: z.string().trim().min(4).max(32).transform((v) => v.toUpperCase()),
  mobile: z
    .string()
    .transform(normalizeMobile)
    .refine((v) => mobileRegex.test(v), 'Enter a valid 10-digit Indian mobile number')
});

const createEnquirySchema = z.object({
  productSku: z
    .union([z.string().trim().min(2).max(32), z.literal(''), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  name: z.string().trim().min(2, 'Name is required').max(120),
  contact: z.string().trim().min(5, 'Mobile number or email is required').max(160),
  city: z
    .union([z.string().trim().max(80), z.literal(''), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  message: z
    .union([z.string().trim().max(500), z.literal(''), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  enquiryType: z.enum(['notify_ready', 'help', 'bulk']).default('notify_ready')
});

const adminLoginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(200)
});

const adminOrderUpdateSchema = z
  .object({
    orderStatus: z.enum(['received', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']).optional(),
    paymentStatus: z.enum(['pending', 'paid', 'refunded']).optional()
  })
  .refine((v) => v.orderStatus !== undefined || v.paymentStatus !== undefined, {
    message: 'Provide orderStatus or paymentStatus'
  });

const adminProductUpdateSchema = z
  .object({
    priceInr: z.number().int().min(1).max(100000).nullable().optional(),
    stock: z.number().int().min(0).max(100000).optional(),
    isVisible: z.boolean().optional(),
    status: z.enum(['active', 'coming_soon']).optional()
  })
  .refine(
    (v) =>
      v.priceInr !== undefined ||
      v.stock !== undefined ||
      v.isVisible !== undefined ||
      v.status !== undefined,
    { message: 'Provide at least one field to update' }
  );

module.exports = {
  createOrderSchema,
  trackOrderSchema,
  createEnquirySchema,
  adminLoginSchema,
  adminOrderUpdateSchema,
  adminProductUpdateSchema,
  normalizeMobile
};
