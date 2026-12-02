import QRCode from 'qrcode';

/** Matriz QR calculada no aparelho. A UI decide como desenhá-la e inclui margem de 4 módulos. */
export function encodePixQr(payload: string): boolean[][] {
  if (!payload) throw new Error('Payload Pix vazio.');
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  return Array.from({ length: qr.modules.size }, (_, row) =>
    Array.from({ length: qr.modules.size }, (_, column) => Boolean(qr.modules.get(row, column))),
  );
}
