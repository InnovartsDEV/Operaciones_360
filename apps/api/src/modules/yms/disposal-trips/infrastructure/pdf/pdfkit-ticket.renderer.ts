import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { create as createQrCode, type QRCode } from 'qrcode';
import { businessTerms } from '@repo/shared';
import { parsePdfBrandLogo } from '../../../../../common/branding/brand-logo';
import type { TicketRendererPort } from '../../domain/ports/ticket-renderer.port';
import type { TicketData } from '../../domain/ticket/ticket-data';
import {
  TICKET_LABEL_WIDTH_PT,
  TICKET_PAGE_MARGIN_PT,
  TICKET_PAPER_WIDTH_MM,
  TICKET_QR_SIZE_MM,
} from './ticket-layout.config';

const POINTS_PER_MM = 72 / 25.4;
const PAGE_WIDTH_PT = TICKET_PAPER_WIDTH_MM * POINTS_PER_MM;
const QR_SIZE_PT = TICKET_QR_SIZE_MM * POINTS_PER_MM;
const MEASURE_HEIGHT_PT = 6000;
const LOGO_WIDTH_PT = 96;

const BODY_FONT = 'Helvetica';
const BOLD_FONT = 'Helvetica-Bold';

type TicketRow = {
  label: string;
  value: string;
  emphasized?: boolean;
};

function rowsOf(data: TicketData): TicketRow[][] {
  const fields = data.fields;
  const groups: TicketRow[][] = [];

  const general: TicketRow[] = [];
  if (fields.client) general.push({ label: 'Cliente', value: data.client });
  if (fields.nit) general.push({ label: 'NIT', value: data.nit });
  if (fields.generator && data.wasteEnabled) {
    general.push({ label: 'Generador', value: data.generator });
  }
  if (general.length > 0) groups.push(general);

  if (fields.plate) {
    groups.push([{ label: 'Placa', value: data.plate, emphasized: true }]);
  }

  const weighing: TicketRow[] = [];
  if (fields.weights) {
    weighing.push(
      { label: 'Fecha Peso 1', value: data.firstWeightAt },
      { label: data.secondWeightAtLabel, value: data.secondWeightAt },
      { label: 'Peso 1', value: data.firstWeight },
      { label: data.secondWeightLabel, value: data.secondWeight },
      { label: 'Peso Neto', value: data.netWeight },
    );
  }
  if (fields.netWeightMethod) {
    weighing.push({ label: 'Método', value: data.netWeightMethod });
  }
  if (fields.allocation) {
    weighing.push({ label: 'Reparto neto', value: data.allocation });
  }
  if (weighing.length > 0) groups.push(weighing);

  const vehicle: TicketRow[] = [];
  if (fields.vehicleType) {
    vehicle.push({ label: 'Tipo de vehículo', value: data.vehicleType });
  }
  if (fields.capacity) {
    vehicle.push({ label: 'Capacidad', value: data.capacity });
  }
  if (fields.driver) {
    vehicle.push({ label: 'Conductor', value: data.driver });
  }
  if (vehicle.length > 0) groups.push(vehicle);

  const detail: TicketRow[] = [];
  if (fields.product) {
    detail.push({
      label: businessTerms(data.wasteEnabled).itemTitle,
      value: data.product,
    });
  }
  if (fields.entryType) {
    detail.push({ label: 'Tipo de ingreso', value: data.entryType });
  }
  if (fields.origin) detail.push({ label: 'Origen', value: data.origin });
  if (fields.destination) {
    detail.push({ label: 'Destino', value: data.destination });
  }
  if (fields.note) detail.push({ label: 'Nota', value: data.note });
  if (detail.length > 0) groups.push(detail);

  return groups;
}

@Injectable()
export class PdfkitTicketRenderer implements TicketRendererPort {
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

    this.logo(doc, data.logo, left, width);

    doc.font(BOLD_FONT).fontSize(9);
    for (const line of data.header.titleLines) {
      doc.text(line, left, doc.y, { width, align: 'center' });
    }
    doc.font(BODY_FONT).fontSize(7.5);
    for (const line of data.header.detailLines) {
      doc.text(line, left, doc.y, { width, align: 'center' });
    }
    this.divider(doc, left, width);

    doc.font(BOLD_FONT).fontSize(13);
    doc.text(`Tiquete No. ${data.ticketNumber}`, left, doc.y, {
      width,
      align: 'center',
    });
    doc.font(BODY_FONT).fontSize(7.5);
    const stageLabel =
      data.stage === 'entry' ? data.texts.stageEntry : data.texts.stageExit;
    doc.text(stageLabel, left, doc.y, {
      width,
      align: 'center',
    });
    doc.y += 6;

    rowsOf(data).forEach((group, index) => {
      if (index > 0) doc.y += 5;
      group.forEach((row) =>
        this.row(
          doc,
          left,
          width,
          row.label,
          row.value,
          row.emphasized === true,
        ),
      );
    });

    doc.y += 4;
    this.divider(doc, left, width);
    this.qr(doc, left, width, data.verificationUrl, data.texts.qrCaption);
    const footerNote = data.texts.footerNote?.trim();
    if (footerNote) {
      doc.y += 6;
      doc.font(BODY_FONT).fontSize(7.5);
      doc.text(footerNote, left, doc.y, { width, align: 'center' });
    }
    return doc.y;
  }

  private logo(
    doc: PDFKit.PDFDocument,
    logoUrl: string | null,
    left: number,
    width: number,
  ) {
    const logo = parsePdfBrandLogo(logoUrl);
    if (!logo) return;
    try {
      const image = (
        doc as unknown as {
          openImage(src: Buffer): { width: number; height: number };
        }
      ).openImage(logo);
      const height = LOGO_WIDTH_PT * (image.height / image.width);
      doc.image(logo, left + (width - LOGO_WIDTH_PT) / 2, doc.y, {
        width: LOGO_WIDTH_PT,
      });
      doc.y += height + 4;
    } catch {
      return;
    }
  }

  private qr(
    doc: PDFKit.PDFDocument,
    left: number,
    width: number,
    url: string,
    caption: string,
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
    doc.text(caption, left, doc.y, { width, align: 'center' });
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
