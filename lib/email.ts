// lib/email.ts
// Utilidad de email con NodeMailer + Gmail App Password
// Usada por la Épica 5 (Gobernanza Comunitaria) para enviar
// credenciales de asamblea con QR a los socios.

import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

interface CredencialParams {
  to: string;
  nombreSocio: string;
  tituloAsamblea: string;
  fechaHora: string;
  lugar: string;
  qrDataUrl: string;  // base64 data URL → se convierte a adjunto CID
  folio: string;
}

export async function enviarCredencialAsamblea(
  params: CredencialParams
): Promise<{ success: boolean; error?: string }> {
  const { to, nombreSocio, tituloAsamblea, fechaHora, lugar, qrDataUrl, folio } = params;

  const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Convocatoria de Asamblea</title>
</head>
<body style="margin:0;padding:0;background:#f0f4f8;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f4f8;padding:32px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0"
          style="background:#ffffff;border-radius:16px;overflow:hidden;
                 box-shadow:0 4px 24px rgba(0,0,0,0.10);">

          <!-- HEADER -->
          <tr>
            <td style="background:linear-gradient(135deg,#0A4F6F,#1592AB);
                        padding:32px 40px;text-align:center;">
              <h1 style="color:#fff;margin:0;font-size:24px;font-weight:700;
                          letter-spacing:0.5px;">
                💧 Hydra — Pozo de Agua Cazadero
              </h1>
              <p style="color:rgba(255,255,255,0.80);margin:8px 0 0;font-size:14px;">
                Sistema de Gestión Comunitaria
              </p>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td style="padding:36px 40px;">
              <p style="color:#374151;font-size:16px;margin:0 0 8px;">
                Estimado/a <strong>${nombreSocio}</strong>,
              </p>
              <p style="color:#6b7280;font-size:15px;line-height:1.6;margin:0 0 28px;">
                Se le convoca a la siguiente asamblea comunitaria.
                Presenta tu credencial QR a la entrada para registrar tu asistencia.
              </p>

              <!-- INFO ASAMBLEA -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;
                        margin-bottom:28px;">
                <tr>
                  <td style="padding:24px 28px;">
                    <h2 style="color:#0A4F6F;font-size:18px;margin:0 0 16px;font-weight:700;">
                      ${tituloAsamblea}
                    </h2>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="color:#6b7280;font-size:13px;padding:4px 0;width:100px;">
                          📅 Fecha:
                        </td>
                        <td style="color:#111827;font-size:14px;font-weight:600;padding:4px 0;">
                          ${fechaHora}
                        </td>
                      </tr>
                      <tr>
                        <td style="color:#6b7280;font-size:13px;padding:4px 0;">
                          📍 Lugar:
                        </td>
                        <td style="color:#111827;font-size:14px;font-weight:600;padding:4px 0;">
                          ${lugar}
                        </td>
                      </tr>
                      <tr>
                        <td style="color:#6b7280;font-size:13px;padding:4px 0;">
                          🪪 Folio:
                        </td>
                        <td style="color:#111827;font-size:14px;font-weight:600;padding:4px 0;">
                          ${folio}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- QR -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:linear-gradient(135deg,#f0f9ff,#e0f2fe);
                        border-radius:12px;border:2px dashed #0ea5e9;margin-bottom:28px;">
                <tr>
                  <td style="padding:28px;text-align:center;">
                    <p style="color:#0A4F6F;font-size:14px;font-weight:700;
                                margin:0 0 12px;text-transform:uppercase;letter-spacing:1px;">
                      🎫 Tu Credencial Digital
                    </p>
                    <p style="color:#374151;font-size:15px;margin:0 0 8px;">
                      Tu código QR de asistencia está adjunto a este correo.
                    </p>
                    <p style="color:#64748b;font-size:13px;margin:0;">
                      Abre el archivo <strong>credencial-qr-${folio}.png</strong> y preséntalo<br/>
                      en la entrada de la asamblea para registrar tu asistencia.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- AVISO -->
              <table width="100%" cellpadding="0" cellspacing="0"
                style="background:#fffbeb;border-radius:10px;border:1px solid #fcd34d;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="color:#92400e;font-size:13px;margin:0;line-height:1.5;">
                      ⚠️ <strong>Importante:</strong> La inasistencia sin justificación genera
                      una multa que será incluida en tu próximo recibo de agua.
                      Si no puedes asistir, comunícate con la administración.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="background:#f8fafc;padding:20px 40px;
                        border-top:1px solid #e2e8f0;text-align:center;">
              <p style="color:#9ca3af;font-size:12px;margin:0;">
                Hydra — Sistema de Gestión de Pozo Comunitario · Cazadero
              </p>
              <p style="color:#d1d5db;font-size:11px;margin:4px 0 0;">
                Este correo fue enviado automáticamente. No responder a este mensaje.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  // Convertir data URL a Buffer y adjuntar como archivo PNG normal
  const base64Data = qrDataUrl.replace(/^data:image\/png;base64,/, '');
  const qrBuffer = Buffer.from(base64Data, 'base64');

  try {
    const info = await transporter.sendMail({
      from: `"${process.env.EMAIL_FROM_NAME || 'Hydra'}" <${process.env.EMAIL_USER}>`,
      to,
      subject: `Convocatoria Asamblea: ${tituloAsamblea} [${folio}]`,
      html,
      attachments: [
        {
          filename: `credencial-qr-${folio}.png`,
          content: qrBuffer,
          contentType: 'image/png',
        },
      ],
    });
    console.log(`[smtp] messageId=${info.messageId}`);
    console.log(`[smtp] accepted=${JSON.stringify(info.accepted)}`);
    console.log(`[smtp] rejected=${JSON.stringify(info.rejected)}`);
    console.log(`[smtp] response=${info.response}`);
    const reallyAccepted = info.accepted && info.accepted.length > 0;
    return { success: reallyAccepted, error: reallyAccepted ? undefined : `Rechazado por SMTP: ${info.response}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    console.error(`[smtp] EXCEPCIÓN:`, message);
    return { success: false, error: message };
  }
}
