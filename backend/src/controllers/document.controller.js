const Document = require('../models/Document.model');
const Load = require('../models/Load.model');
const Notification = require('../models/Notification.model');
const { generateBillOfLading } = require('../services/pdf.service');

// Upload a new document
exports.uploadDocument = async (req, res) => {
  try {
    const { type, expiryDate, loadId } = req.body;
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

    const docData = {
      ownerId: req.user._id,
      type,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      fileUrl: `/uploads/${req.user.role}/${req.file.filename}`,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      status: 'pending',
    };

    if (expiryDate) docData.expiryDate = new Date(expiryDate);
    if (loadId) docData.loadId = loadId;

    const document = await Document.create(docData);

    // If it is proof of delivery (POD), link to the load and trigger status update!
    if (type === 'proof_of_delivery' && loadId) {
      const load = await Load.findById(loadId);
      if (load) {
        load.podId = document._id;
        load.podPhoto = document.fileUrl;
        load.status = 'delivered';
        load.deliveredAt = new Date();
        load.statusHistory.push({
          status: 'delivered',
          updatedBy: req.user._id,
          notes: 'Proof of Delivery (POD) uploaded. Shipment completed.',
          timestamp: new Date(),
        });
        await load.save();

        // Send notifications
        await Notification.create({
          recipientId: load.postedBy,
          type: 'load_delivered',
          title: 'Load Delivered Confirmation',
          message: `Load ${load.loadNumber} has been delivered. Proof of delivery uploaded by driver.`,
          loadId: load._id,
          documentId: document._id,
        });
      }
    }

    res.status(201).json({ success: true, message: 'Document uploaded successfully.', data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Retrieve documents (filtered)
exports.getDocuments = async (req, res) => {
  try {
    const { ownerId, type, status, loadId } = req.query;
    const filter = {};

    if (ownerId) filter.ownerId = ownerId;
    else if (req.user.role !== 'admin') filter.ownerId = req.user._id;

    if (type) filter.type = type;
    if (status) filter.status = status;
    if (loadId) filter.loadId = loadId;

    const documents = await Document.find(filter)
      .populate('ownerId', 'firstName lastName profile role')
      .populate('loadId', 'loadNumber status')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: documents.length, data: documents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Admin Approve / Reject document
exports.approveRejectDocument = async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status update' });
    }

    const document = await Document.findById(req.params.id);
    if (!document) return res.status(404).json({ success: false, message: 'Document not found' });

    document.status = status;
    document.rejectionReason = rejectionReason || '';
    document.approvedBy = req.user._id;
    document.approvedAt = new Date();
    await document.save();

    // Notify user of document status update
    await Notification.create({
      recipientId: document.ownerId,
      type: status === 'approved' ? 'document_approved' : 'document_rejected',
      title: status === 'approved' ? 'Document Approved' : 'Document Rejected',
      message: status === 'approved'
        ? `Your uploaded document (${document.type.replace('_', ' ')}) has been verified.`
        : `Your document (${document.type.replace('_', ' ')}) was rejected. Reason: ${rejectionReason}`,
      documentId: document._id,
    });

    res.json({ success: true, message: `Document status set to ${status}`, data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Electronically Sign Document
exports.signDocument = async (req, res) => {
  try {
    const { signatureData } = req.body;
    const document = await Document.findById(req.params.id);
    if (!document) return res.status(404).json({ success: false, message: 'Document not found' });

    document.isSigned = true;
    document.signedBy = req.user._id;
    document.signedAt = new Date();
    document.signatureData = signatureData;
    await document.save();

    res.json({ success: true, message: 'Document e-signed successfully.', data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Auto-generate Bill of Lading (BOL) from Load Data
exports.generateBOL = async (req, res) => {
  try {
    const load = await Load.findById(req.params.loadId);
    if (!load) return res.status(404).json({ success: false, message: 'Load not found' });

    // Generate PDF
    const pdfUrl = await generateBillOfLading(load);

    // Save as Document
    const bolDoc = await Document.create({
      ownerId: load.postedBy,
      loadId: load._id,
      type: 'bill_of_lading',
      fileName: pdfUrl.split('/').pop(),
      originalName: `BOL-${load.loadNumber}.pdf`,
      fileUrl: pdfUrl,
      status: 'approved',
      isAutoGenerated: true,
    });

    load.bolId = bolDoc._id;
    await load.save();

    res.status(201).json({ success: true, message: 'BOL PDF generated successfully.', data: bolDoc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Expiry warning tracker (CDL, Medical Card)
exports.getExpiringDocs = async (req, res) => {
  try {
    const daysAhead = [30, 15, 7];
    const expiringSoon = [];

    for (const days of daysAhead) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + days);
      
      const startOfDay = new Date(targetDate.setHours(0, 0, 0, 0));
      const endOfDay = new Date(targetDate.setHours(23, 59, 59, 999));

      const docs = await Document.find({
        expiryDate: { $gte: startOfDay, $lte: endOfDay },
        status: { $ne: 'expired' },
      }).populate('ownerId', 'firstName lastName email profile');

      expiringSoon.push(...docs.map(doc => ({ doc, daysLeft: days })));
    }

    res.json({ success: true, count: expiringSoon.length, data: expiringSoon });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
