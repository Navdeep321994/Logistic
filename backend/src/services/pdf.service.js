const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

// Helper: draw simple horizontal line
const drawLine = (doc, y) => {
  doc.strokeColor('#cccccc').lineWidth(1).moveTo(50, y).lineTo(550, y).stroke();
};

// ── Generate Rate Confirmation PDF ───────────────────────────────────────────
exports.generateRateConfirmation = (load) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const filename = `rate-confirm-${load.loadNumber}-${Date.now()}.pdf`;
      const docPath = path.join(__dirname, '../../uploads/documents');
      ensureDir(docPath);
      const filePath = path.join(docPath, filename);
      const writeStream = fs.createWriteStream(filePath);
      doc.pipe(writeStream);

      // Header
      doc.fillColor('#1e3a8a').fontSize(24).text('LOGITRACK TMS', 50, 50);
      doc.fillColor('#333333').fontSize(14).text('RATE CONFIRMATION AGREEMENT', 50, 80);
      doc.fontSize(10).text(`Load Number: ${load.loadNumber}`, 400, 50);
      doc.text(`Date Issued: ${new Date().toLocaleDateString()}`, 400, 65);
      doc.text(`Status: ${load.status.toUpperCase()}`, 400, 80);

      drawLine(doc, 110);

      // Addresses
      doc.fontSize(12).fillColor('#1e3a8a').text('SHIPMENT DETAILS', 50, 130);
      
      doc.fontSize(10).fillColor('#555555').text('Pickup Address:', 50, 160);
      doc.fillColor('#000000').text(load.pickupLocation.fullAddress || `${load.pickupLocation.city}, ${load.pickupLocation.state}`, 50, 175);
      doc.fillColor('#555555').text(`Date/Time: ${new Date(load.pickupDate).toLocaleDateString()} ${load.pickupTime || ''}`, 50, 195);

      doc.fillColor('#555555').text('Delivery Address:', 300, 160);
      doc.fillColor('#000000').text(load.deliveryLocation.fullAddress || `${load.deliveryLocation.city}, ${load.deliveryLocation.state}`, 300, 175);
      doc.fillColor('#555555').text(`Date/Time: ${new Date(load.deliveryDate).toLocaleDateString()} ${load.deliveryTime || ''}`, 300, 195);

      drawLine(doc, 225);

      // Specifications
      doc.fontSize(12).fillColor('#1e3a8a').text('CARGO & EQUIPMENT DETAILS', 50, 245);
      
      doc.fontSize(10).fillColor('#555555').text('Commodity Type:', 50, 275);
      doc.fillColor('#000000').text(load.commodity, 150, 275);

      doc.fillColor('#555555').text('Total Weight:', 50, 295);
      doc.fillColor('#000000').text(`${load.weight} lbs`, 150, 295);

      doc.fillColor('#555555').text('Equipment Needed:', 300, 275);
      doc.fillColor('#000000').text(load.equipmentType.toUpperCase().replace('_', ' '), 420, 275);

      doc.fillColor('#555555').text('Total Distance:', 300, 295);
      doc.fillColor('#000000').text(`${load.totalMiles || 0} miles`, 420, 295);

      drawLine(doc, 325);

      // Rates
      doc.fontSize(12).fillColor('#1e3a8a').text('CHARGES & BILLING', 50, 345);

      doc.fontSize(10).fillColor('#555555').text('Base Contract Rate:', 50, 375);
      doc.fillColor('#000000').text(`$${load.totalRate ? load.totalRate.toFixed(2) : '0.00'}`, 180, 375);

      doc.fillColor('#555555').text('Fuel Surcharge:', 50, 395);
      doc.fillColor('#000000').text(`$${load.fuelSurcharge ? load.fuelSurcharge.toFixed(2) : '0.00'}`, 180, 395);

      doc.fillColor('#555555').text('Detention Rate:', 300, 375);
      doc.fillColor('#000000').text(`$${load.detentionRate ? load.detentionRate.toFixed(2) : '0.00'}/hr`, 420, 375);

      const totalValue = (load.totalRate || 0) + (load.fuelSurcharge || 0);
      doc.fontSize(12).fillColor('#1e3a8a').text('Total Guaranteed Pay:', 300, 420);
      doc.fontSize(14).fillColor('#22c55e').text(`$${totalValue.toFixed(2)} USD`, 430, 418);

      drawLine(doc, 460);

      // Special Instructions & Terms
      doc.fontSize(10).fillColor('#555555').text('Special Instructions:', 50, 480);
      doc.fillColor('#000000').text(load.specialInstructions || 'None provided. Standard operating compliance is active.', 50, 495, { width: 500 });

      // Signatures
      doc.fontSize(10).fillColor('#555555').text('Broker / Authorized Signature', 50, 600);
      doc.fillColor('#000000').text('LogiTrack Admin Desk', 50, 630);

      doc.fillColor('#555555').text('Carrier Acceptance / Signature', 300, 600);
      doc.fillColor('#000000').text('Signed Electronically', 300, 630);

      doc.end();

      writeStream.on('finish', () => {
        resolve(`/uploads/documents/${filename}`);
      });
    } catch (err) {
      reject(err);
    }
  });
};

// ── Generate Bill of Lading (BOL) ─────────────────────────────────────────────
exports.generateBillOfLading = (load) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const filename = `bol-${load.loadNumber}-${Date.now()}.pdf`;
      const docPath = path.join(__dirname, '../../uploads/documents');
      ensureDir(docPath);
      const filePath = path.join(docPath, filename);
      const writeStream = fs.createWriteStream(filePath);
      doc.pipe(writeStream);

      // Title & Header
      doc.fillColor('#0f172a').fontSize(22).text('BILL OF LADING', 50, 50);
      doc.fontSize(9).text('LogiTrack Supply Chain Logistics Standard BOL', 50, 75);
      doc.fontSize(11).text(`BOL Number: BOL-${load.loadNumber}`, 380, 50);
      doc.text(`Date of Load: ${new Date(load.pickupDate).toLocaleDateString()}`, 380, 65);

      drawLine(doc, 90);

      // Shipper and Consignee Information
      doc.fontSize(10).fillColor('#1e293b').text('SHIPPER (PICKUP FROM):', 50, 110);
      doc.fillColor('#000000').text(load.pickupLocation.fullAddress || `${load.pickupLocation.city}, ${load.pickupLocation.state}`, 50, 125, { width: 220 });

      doc.fillColor('#1e293b').text('CONSIGNEE (DELIVER TO):', 300, 110);
      doc.fillColor('#000000').text(load.deliveryLocation.fullAddress || `${load.deliveryLocation.city}, ${load.deliveryLocation.state}`, 300, 125, { width: 220 });

      drawLine(doc, 185);

      // Carrier Details
      doc.fontSize(10).fillColor('#1e293b').text('CARRIER DETAIL:', 50, 205);
      doc.fontSize(9).fillColor('#555555').text('Driver Assigned:', 50, 220);
      doc.fillColor('#000000').text(load.assignedDriver ? 'Driver Verified' : 'Unassigned', 150, 220);
      doc.fillColor('#555555').text('Equipment:', 300, 220);
      doc.fillColor('#000000').text(load.equipmentType.toUpperCase().replace('_', ' '), 380, 220);

      drawLine(doc, 250);

      // Item description table
      doc.fontSize(10).fillColor('#1e293b').text('CARGO DESCRIPTION', 50, 270);
      
      // Table Header
      doc.rect(50, 290, 500, 20).fill('#f1f5f9');
      doc.fillColor('#0f172a').text('Item Description', 60, 296);
      doc.text('Weight (lbs)', 250, 296);
      doc.text('Hazmat?', 370, 296);
      doc.text('Fragile?', 470, 296);

      // Table Row
      doc.fillColor('#000000');
      doc.text(load.commodity, 60, 320, { width: 180 });
      doc.text(`${load.weight} lbs`, 250, 320);
      doc.text(load.isHazardous ? 'YES' : 'NO', 370, 320);
      doc.text(load.isFragile ? 'YES' : 'NO', 470, 320);

      drawLine(doc, 360);

      // Special Instructions
      doc.fontSize(10).fillColor('#1e293b').text('Special Cargo Handling & Safety Instructions:', 50, 380);
      doc.fillColor('#334155').text(load.specialInstructions || 'Strict adherence to HOS and transport velocity compliance. Maintain reefer logs if applicable.', 50, 395, { width: 500 });

      // Receipt signatures
      doc.rect(50, 500, 500, 120).strokeColor('#cbd5e1').stroke();
      doc.fontSize(9).fillColor('#475569').text('SHIPPER SIGN-OFF (LOADED):', 60, 510);
      doc.text('Date: ______________ Time: ________', 60, 545);
      
      doc.text('CONSIGNEE SIGN-OFF (DELIVERED):', 300, 510);
      doc.text('Date: ______________ Time: ________', 300, 545);

      if (load.podSignature) {
        doc.fontSize(10).fillColor('#22c55e').text('ELECTRONIC POD RECEIVED', 300, 580);
      }

      doc.end();

      writeStream.on('finish', () => {
        resolve(`/uploads/documents/${filename}`);
      });
    } catch (err) {
      reject(err);
    }
  });
};

// ── Generate Invoice PDF ──────────────────────────────────────────────────────
exports.generateInvoice = (payment, load) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const filename = `invoice-${payment.invoiceNumber}-${Date.now()}.pdf`;
      const docPath = path.join(__dirname, '../../uploads/documents');
      ensureDir(docPath);
      const filePath = path.join(docPath, filename);
      const writeStream = fs.createWriteStream(filePath);
      doc.pipe(writeStream);

      // Header
      doc.fillColor('#0284c7').fontSize(26).text('LOGITRACK INVOICE', 50, 50);
      doc.fontSize(9).fillColor('#555555').text('Express freight invoicing automated service', 50, 80);

      doc.fontSize(10).text(`Invoice Number: ${payment.invoiceNumber}`, 380, 50);
      doc.text(`Billing Date: ${new Date().toLocaleDateString()}`, 380, 65);
      doc.text(`Due Date: ${new Date(payment.dueDate).toLocaleDateString()}`, 380, 80);
      doc.fillColor(payment.status === 'paid' ? '#22c55e' : '#e11d48').text(`Status: ${payment.status.toUpperCase()}`, 380, 95);

      drawLine(doc, 120);

      // Billings Addresses
      doc.fontSize(10).fillColor('#475569').text('BILL TO:', 50, 140);
      doc.fillColor('#000000').text('Client Shipper Desk', 50, 155);
      doc.text(`Billing ID Reference: ${payment.payerId}`, 50, 170);

      doc.fillColor('#475569').text('REMIT TO (PAYEE):', 300, 140);
      doc.fillColor('#000000').text('LogiTrack Carrier Partner network', 300, 155);
      doc.text(`Payee Reference: ${payment.payeeId}`, 300, 170);

      drawLine(doc, 200);

      // Shipment details
      doc.fontSize(10).fillColor('#0284c7').text('LOAD TRANSACTION DESCRIPTION', 50, 220);
      doc.fontSize(9).fillColor('#555555').text(`Load reference: ${load.loadNumber} (${load.commodity})`, 50, 235);
      doc.text(`Route: ${load.pickupLocation.city}, ${load.pickupLocation.state} → ${load.deliveryLocation.city}, ${load.deliveryLocation.state}`, 50, 248);

      // Invoice line item table
      doc.rect(50, 280, 500, 20).fill('#f8fafc');
      doc.fillColor('#334155').fontSize(10).text('Invoice Item', 60, 286);
      doc.text('Rate/Calculated Basis', 300, 286);
      doc.text('Line Price', 470, 286);

      // Line items
      let currentY = 315;
      
      // Item 1: Base freight rate
      doc.fillColor('#000000').fontSize(9).text('Base Contract Freight haulage', 60, currentY);
      doc.text(`Flat Rate or Per Mile`, 300, currentY);
      doc.text(`$${payment.baseRate.toFixed(2)}`, 470, currentY);
      currentY += 25;

      // Item 2: Fuel surcharge
      if (payment.fuelSurcharge > 0) {
        doc.text('Fuel Surcharge escalation', 60, currentY);
        doc.text('FSC index adjustment', 300, currentY);
        doc.text(`$${payment.fuelSurcharge.toFixed(2)}`, 470, currentY);
        currentY += 25;
      }

      // Item 3: Detention
      if (payment.detentionCharges > 0) {
        doc.text('Detention charges', 60, currentY);
        doc.text(`${payment.detentionHours || 1} hrs recorded`, 300, currentY);
        doc.text(`$${payment.detentionCharges.toFixed(2)}`, 470, currentY);
        currentY += 25;
      }

      // Item 4: QuickPay fees
      if (payment.quickPayFee > 0) {
        doc.fillColor('#e11d48').text('Quick Pay accelerated settlement fee (2%)', 60, currentY);
        doc.text('Fast release billing', 300, currentY);
        doc.text(`-$${payment.quickPayFee.toFixed(2)}`, 470, currentY);
        currentY += 25;
      }

      drawLine(doc, currentY);
      currentY += 15;

      // Totals
      doc.fontSize(11).fillColor('#000000').text('Invoice Total Summary:', 300, currentY);
      doc.fontSize(14).fillColor('#0284c7').text(`$${payment.totalAmount.toFixed(2)} USD`, 430, currentY - 3);

      doc.fontSize(8).fillColor('#94a3b8').text('Thank you for choosing LogiTrack TMS. Automated processing enabled via Stripe.', 50, 680, { align: 'center' });

      doc.end();

      writeStream.on('finish', () => {
        resolve(`/uploads/documents/${filename}`);
      });
    } catch (err) {
      reject(err);
    }
  });
};
