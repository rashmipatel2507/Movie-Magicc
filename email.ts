import nodemailer from 'nodemailer';

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface BookingSnackEmailItem {
  id: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface BookingEmailPayload {
  bookingRef: string;
  customerName: string;
  customerEmail: string;
  movieName: string;
  movieLanguage: string;
  theatreName: string;
  theatreLocation: string;
  bookingDate: string;
  showtime: string;
  format: string;
  selectedSeats: string[];
  ticketCount: number;
  originalAmount: number;
  convenienceFee: number;
  snackItems?: BookingSnackEmailItem[];
  snacksAmount?: number;
  discountApplied: number;
  couponCode?: string;
  finalAmount: number;
  paymentStatus: string;
  paymentMethod: string;
  paymentReference: string;
}

export function buildBookingEmailHtml(data: BookingEmailPayload): string {
  const safeName = escapeHtml(data.customerName);
  const safeRef = escapeHtml(data.bookingRef);
  const safeMovie = escapeHtml(data.movieName);
  const safeLang = escapeHtml(data.movieLanguage);
  const safeTheatre = escapeHtml(data.theatreName);
  const safeLocation = escapeHtml(data.theatreLocation);
  const safeDate = escapeHtml(data.bookingDate);
  const safeShowtime = escapeHtml(data.showtime);
  const safeFormat = escapeHtml(data.format);
  const safeSeats = escapeHtml(data.selectedSeats.join(', '));
  const safePaymentStatus = escapeHtml(data.paymentStatus.toUpperCase());
  const safeMethod = escapeHtml(data.paymentMethod);
  const safePayRef = escapeHtml(data.paymentReference);
  const safeCoupon = data.couponCode ? ` (${escapeHtml(data.couponCode)})` : '';
  const snackItems = Array.isArray(data.snackItems) ? data.snackItems : [];
  const snacksAmount = Number(data.snacksAmount || 0);

  const snacksSectionHtml =
    snackItems.length > 0
      ? `
        <div style="margin-top:16px;">
          <div style="font-size:12px;font-weight:bold;color:#8C521E;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
            Snacks &amp; Beverages Pre-Order
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background-color:#F5EBD9;border:1px solid #D8C19F;border-radius:12px;font-size:13px;">
            ${snackItems
              .map(
                (item, idx) => `
              <tr>
                <td style="color:#2C1810;${idx < snackItems.length - 1 ? 'border-bottom:1px solid #E5D4B7;' : ''}">
                  <strong>${escapeHtml(item.name)}</strong>
                  <span style="color:#6B4A35;font-size:12px;"> (${escapeHtml(item.category)}) &times; ${Number(item.quantity)}</span>
                </td>
                <td style="text-align:right;font-family:monospace;font-weight:bold;color:#2C1810;${idx < snackItems.length - 1 ? 'border-bottom:1px solid #E5D4B7;' : ''}">
                  ₹${Number(item.subtotal).toFixed(2)}
                </td>
              </tr>`
              )
              .join('')}
          </table>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MovieBook Ticket Confirmation - ${safeRef}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F5EBD9;font-family:'Segoe UI',Arial,sans-serif;color:#2C1810;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#FAF4E8;border:2px solid #C88A3B;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background-color:#26140C;padding:24px 28px;text-align:left;border-bottom:3px solid #C88A3B;">
        <div style="font-family:Georgia,serif;font-size:26px;font-weight:bold;color:#FAF4E8;">MovieBook</div>
        <div style="font-size:12px;color:#DFB16B;letter-spacing:1px;margin-top:4px;">BOOK &bull; WATCH &bull; ENJOY.</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <div style="font-size:12px;font-weight:bold;color:#8C521E;text-transform:uppercase;letter-spacing:1.2px;">Booking Confirmation</div>
        <h1 style="font-family:Georgia,serif;font-size:24px;margin:6px 0 10px 0;color:#2C1810;">Your Seats Are Confirmed, ${safeName}!</h1>
        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#4A2E20;">
          Thank you for booking with MovieBook. Your payment has been verified and your cinema tickets are ready. Please present Booking ID <strong>${safeRef}</strong> at the theatre entrance.
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="10" style="background-color:#F5EBD9;border:1px solid #D8C19F;border-radius:12px;font-size:13px;">
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Booking ID</strong></td>
            <td style="text-align:right;font-family:monospace;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeRef}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Customer Name</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeName}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Movie Name</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeMovie}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Movie Language</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeLang}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Theatre Name</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeTheatre} (${safeLocation})</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Booking Date</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeDate}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Showtime</strong></td>
            <td style="text-align:right;color:#2C1810;border-bottom:1px solid #E5D4B7;">${safeShowtime} (${safeFormat})</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;border-bottom:1px solid #E5D4B7;"><strong>Selected Seats</strong></td>
            <td style="text-align:right;font-family:monospace;font-weight:bold;color:#8C521E;border-bottom:1px solid #E5D4B7;">${safeSeats}</td>
          </tr>
          <tr>
            <td style="color:#6B4A35;"><strong>Number of Tickets</strong></td>
            <td style="text-align:right;font-weight:bold;color:#2C1810;">${data.ticketCount}</td>
          </tr>
        </table>

        ${snacksSectionHtml}

        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="margin-top:16px;background-color:#3A2014;color:#FAF4E8;border-radius:12px;font-size:13px;">
          <tr>
            <td style="color:#EAD8BE;">Tickets &amp; Convenience Fee (incl. fee ₹${data.convenienceFee.toFixed(2)})</td>
            <td style="text-align:right;font-family:monospace;">₹${(data.originalAmount + data.convenienceFee).toFixed(2)}</td>
          </tr>
          ${
            snacksAmount > 0
              ? `
          <tr>
            <td style="color:#EAD8BE;">Snacks &amp; Beverages Subtotal</td>
            <td style="text-align:right;font-family:monospace;">₹${snacksAmount.toFixed(2)}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="color:#DFB16B;">Discount Applied${safeCoupon}</td>
            <td style="text-align:right;font-family:monospace;color:#DFB16B;">-₹${data.discountApplied.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="font-size:15px;font-weight:bold;border-top:1px solid #5C3622;padding-top:10px;">Final Amount Paid</td>
            <td style="text-align:right;font-family:monospace;font-size:16px;font-weight:bold;color:#DFB16B;border-top:1px solid #5C3622;padding-top:10px;">₹${data.finalAmount.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="color:#EAD8BE;font-size:12px;">Payment Status (${safeMethod})</td>
            <td style="text-align:right;font-size:12px;font-weight:bold;color:#DFB16B;">${safePaymentStatus} &bull; ${safePayRef}</td>
          </tr>
        </table>

        <p style="margin:20px 0 0 0;font-size:12px;color:#6B4A35;text-align:center;">
          Arrive 15 minutes prior to showtime. Sit back, grab warm caramel popcorn, and enjoy the show!
        </p>
      </td>
    </tr>
    <tr>
      <td style="background-color:#26140C;padding:14px 28px;text-align:center;font-size:11px;color:#D9B98A;">
        &copy; ${new Date().getFullYear()} MovieBook Cinema &bull; Automated Ticket Confirmation
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || 587);

  if (host && user && pass) {
    return {
      mode: 'smtp' as const,
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      }),
    };
  }

  return {
    mode: 'preview' as const,
    transporter: nodemailer.createTransport({
      jsonTransport: true,
    }),
  };
}

export async function sendBookingConfirmationEmail(
  payload: BookingEmailPayload
): Promise<{ sent: boolean; mode: 'smtp' | 'preview'; html: string }> {
  const html = buildBookingEmailHtml(payload);
  const { mode, transporter } = createTransporter();
  const from = process.env.SMTP_FROM?.trim() || 'MovieBook Cinema <bookings@moviebook.cinema>';

  try {
    await transporter.sendMail({
      from,
      to: payload.customerEmail,
      subject: `Booking Confirmed: ${payload.movieName} (${payload.bookingRef})`,
      html,
    });
    return { sent: true, mode, html };
  } catch (err) {
    console.error('Email dispatch error:', err);
    return { sent: false, mode, html };
  }
}

export async function sendPasswordResetEmail(
  toEmail: string,
  name: string,
  resetCode: string
): Promise<{ sent: boolean; mode: 'smtp' | 'preview' }> {
  const { mode, transporter } = createTransporter();
  const from = process.env.SMTP_FROM?.trim() || 'MovieBook Cinema <bookings@moviebook.cinema>';
  const html = `
    <div style="background:#F5EBD9;padding:24px;font-family:Arial,sans-serif;color:#2C1810;">
      <div style="max-width:480px;margin:0 auto;background:#FAF4E8;border:2px solid #C88A3B;border-radius:12px;padding:24px;">
        <h2 style="font-family:Georgia,serif;margin-top:0;color:#26140C;">MovieBook Password Reset</h2>
        <p>Hello ${escapeHtml(name)},</p>
        <p>Use the verification code below to reset your MovieBook account password. It expires in 15 minutes.</p>
        <div style="font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:4px;background:#26140C;color:#DFB16B;padding:12px 18px;border-radius:8px;text-align:center;margin:16px 0;">
          ${escapeHtml(resetCode)}
        </div>
        <p style="font-size:12px;color:#6B4A35;">If you did not request this reset, you can safely ignore this message.</p>
      </div>
    </div>
  `;
  try {
    await transporter.sendMail({
      from,
      to: toEmail,
      subject: 'MovieBook Password Reset Code',
      html,
    });
    return { sent: true, mode };
  } catch (err) {
    console.error('Reset email error:', err);
    return { sent: false, mode };
  }
}
