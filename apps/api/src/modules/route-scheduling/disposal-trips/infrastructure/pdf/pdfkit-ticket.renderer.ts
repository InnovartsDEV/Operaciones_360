import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { create as createQrCode, type QRCode } from 'qrcode';
import type { TicketRendererPort } from '../../domain/ports/ticket-renderer.port';
import type { TicketData } from '../../domain/ticket/ticket-data';
import {
  TICKET_COMPANY,
  TICKET_LABEL_WIDTH_PT,
  TICKET_PAGE_MARGIN_PT,
  TICKET_PAPER_WIDTH_MM,
  TICKET_QR_CAPTION,
  TICKET_QR_SIZE_MM,
  TICKET_STAGE_LABEL,
} from './ticket-layout.config';

const POINTS_PER_MM = 72 / 25.4;
const PAGE_WIDTH_PT = TICKET_PAPER_WIDTH_MM * POINTS_PER_MM;
const QR_SIZE_PT = TICKET_QR_SIZE_MM * POINTS_PER_MM;
const MEASURE_HEIGHT_PT = 6000;
const LOGO_WIDTH_PT = 96;
const LOGO_ASPECT = 420 / 400;

const BODY_FONT = 'Helvetica';
const BOLD_FONT = 'Helvetica-Bold';

type TicketRow = [label: string, value: string];

function rowsOf(data: TicketData): TicketRow[][] {
  return [
    [
      ['Cliente', data.client],
      ['NIT', data.nit],
      ['Generador', data.generator],
    ],
    [['Placa', data.plate]],
    [
      ['Fecha Peso 1', data.firstWeightAt],
      [data.secondWeightAtLabel, data.secondWeightAt],
      ['Peso 1', data.firstWeight],
      [data.secondWeightLabel, data.secondWeight],
      ['Peso Neto', data.netWeight],
      ['Método', data.netWeightMethod],
      ['Reparto neto', data.allocation],
    ],
    [
      ['Tipo de vehículo', data.vehicleType],
      ['Capacidad', data.capacity],
      ['Conductor', data.driver],
    ],
    [
      ['Producto', data.product],
      ['Tipo de ingreso', data.entryType],
      ['Origen', data.origin],
      ['Destino', data.destination],
      ['Nota', data.note],
    ],
  ];
}

@Injectable()
export class PdfkitTicketRenderer implements TicketRendererPort {
  private readonly logo = readFileSync(
    join(__dirname, '../assets/ticket-logo.png'),
  );

  async render(data: TicketData): Promise<Buffer> {
    const height = this.measure(data);
    return this.build(data, height);
  }

  private measure(data: TicketData): number {
    const doc = new PDFDocument({
      size: [PAGE_WIDTH_PT, MEASURE_HEIGHT_PT],
      margin: TICKET_PAGE_MARGIN_PT,
    });
    doc.on('data', () => undefined);
    const endY = this.draw(doc, data);
    doc.end();
    return Math.ceil(endY + TICKET_PAGE_MARGIN_PT);
  }

  private build(data: TicketData, height: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: [PAGE_WIDTH_PT, height],
        margin: TICKET_PAGE_MARGIN_PT,
        info: { Title: `Tiquete ${data.ticketNumber}` },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      this.draw(doc, data);
      doc.end();
    });
  }

  private draw(doc: PDFKit.PDFDocument, data: TicketData): number {
    const left = TICKET_PAGE_MARGIN_PT;
    const width = PAGE_WIDTH_PT - TICKET_PAGE_MARGIN_PT * 2;
    doc.y = TICKET_PAGE_MARGIN_PT;

    doc.image(this.logo, left + (width - LOGO_WIDTH_PT) / 2, doc.y, {
      width: LOGO_WIDTH_PT,
    });
    doc.y += LOGO_WIDTH_PT * LOGO_ASPECT + 4;

    doc.font(BOLD_FONT).fontSize(9);
    doc.text(TICKET_COMPANY.name, left, doc.y, { width, align: 'center' });
    doc.text(TICKET_COMPANY.nit, left, doc.y, { width, align: 'center' });
    doc.text(TICKET_COMPANY.park, left, doc.y, { width, align: 'center' });
    doc.font(BODY_FONT).fontSize(7.5);
    doc.text(TICKET_COMPANY.address, left, doc.y, { width, align: 'center' });
    doc.text(TICKET_COMPANY.phone, left, doc.y, { width, align: 'center' });
    this.divider(doc, left, width);

    doc.font(BOLD_FONT).fontSize(13);
    doc.text(`Tiquete No. ${data.ticketNumber}`, left, doc.y, {
      width,
      align: 'center',
    });
    doc.font(BODY_FONT).fontSize(7.5);
    doc.text(TICKET_STAGE_LABEL[data.stage], left, doc.y, {
      width,
      align: 'center',
    });
    doc.y += 6;

    rowsOf(data).forEach((group, index) => {
      if (index > 0) doc.y += 5;
      group.forEach(([label, value]) =>
        this.row(doc, left, width, label, value, index === 1),
      );
    });

    doc.y += 4;
    this.divider(doc, left, width);
    this.qr(doc, left, width, data.verificationUrl);
    return doc.y;
  }

  private qr(
    doc: PDFKit.PDFDocument,
    left: number,
    width: number,
    url: string,
  ) {
    const code: QRCode = createQrCode(url, { errorCorrectionLevel: 'M' });
    const size = code.modules.size;
    const cell = QR_SIZE_PT / size;
    const originX = left + (width - QR_SIZE_PT) / 2;
    const originY = doc.y + 2;
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (code.modules.get(row, col)) {
          doc.rect(originX + col * cell, originY + row * cell, cell, cell);
        }
      }
    }
    doc.fillColor('black').fill();
    doc.y = originY + QR_SIZE_PT + 4;
    doc.font(BODY_FONT).fontSize(7.5);
    doc.text(TICKET_QR_CAPTION, left, doc.y, { width, align: 'center' });
  }

  private row(
    doc: PDFKit.PDFDocument,
    left: number,
    width: number,
    label: string,
    value: string,
    emphasized: boolean,
  ) {
    const valueWidth = width - TICKET_LABEL_WIDTH_PT;
    const top = doc.y;
    doc.font(BOLD_FONT).fontSize(8.5);
    const labelHeight = doc.heightOfString(`${label}:`, {
      width: TICKET_LABEL_WIDTH_PT,
    });
    doc.text(`${label}:`, left, top, { width: TICKET_LABEL_WIDTH_PT });
    doc
      .font(emphasized ? BOLD_FONT : BODY_FONT)
      .fontSize(emphasized ? 11 : 8.5);
    const valueHeight = doc.heightOfString(value, { width: valueWidth });
    doc.text(value, left + TICKET_LABEL_WIDTH_PT, top, { width: valueWidth });
    doc.y = top + Math.max(labelHeight, valueHeight) + 2;
  }

  private divider(doc: PDFKit.PDFDocument, left: number, width: number) {
    doc.y += 3;
    doc
      .moveTo(left, doc.y)
      .lineTo(left + width, doc.y)
      .dash(1.5, { space: 1.5 })
      .lineWidth(0.5)
      .stroke()
      .undash();
    doc.y += 6;
  }
}
