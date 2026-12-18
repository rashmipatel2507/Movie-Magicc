import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.ts';

function resolveSandboxHmacKey(): string {
  const fromEnv = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const secretFile = path.join(DATA_DIR, '.sandbox_hmac_key');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SANDBOX_HMAC_KEY = resolveSandboxHmacKey();

export interface PaymentOrderResult {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  mode: 'razorpay_test' | 'sandbox';
  keyId?: string;
  sandboxToken?: string;
}

export async function createPaymentOrder(
  bookingRef: string,
  finalAmountInr: number
): Promise<PaymentOrderResult> {
  const amountPaise = Math.max(100, Math.round(finalAmountInr * 100));
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (keyId && keySecret) {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: bookingRef,
        payment_capture: 1,
      }),
    });

    if (resp.ok) {
      const data = (await resp.json()) as { id: string; amount: number };
      return {
        orderId: data.id,
        amountPaise: data.amount,
        currency: 'INR',
        mode: 'razorpay_test',
        keyId,
      };
    }
  }

  // Cryptographically signed Razorpay-compatible Sandbox Order
  const orderId = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
  const sandboxToken = crypto
    .createHmac('sha256', SANDBOX_HMAC_KEY)
    .update(`${orderId}|${bookingRef}|${amountPaise}`)
    .digest('hex');

  return {
    orderId,
    amountPaise,
    currency: 'INR',
    mode: 'sandbox',
    sandboxToken,
  };
}

export function verifyRazorpayOrSandboxPayment(params: {
  mode: 'razorpay_test' | 'sandbox';
  orderId: string;
  paymentId: string;
  signature: string;
  bookingRef: string;
  amountPaise: number;
  sandboxToken?: string;
}): boolean {
  if (params.mode === 'razorpay_test') {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) return false;
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${params.orderId}|${params.paymentId}`)
      .digest('hex');
    const a = Buffer.from(params.signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Sandbox verification
  const expectedToken = crypto
    .createHmac('sha256', SANDBOX_HMAC_KEY)
    .update(`${params.orderId}|${params.bookingRef}|${params.amountPaise}`)
    .digest('hex');
  if (!params.sandboxToken) return false;
  const a = Buffer.from(params.sandboxToken, 'utf8');
  const b = Buffer.from(expectedToken, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b) && params.paymentId.startsWith('pay_sbx_');
}
