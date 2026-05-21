const express = require('express');
const router = express.Router();
const documentController = require('../controllers/document.controller');
const { protect } = require('../middleware/auth.middleware');
const { isAdmin } = require('../middleware/rbac.middleware');
const upload = require('../middleware/upload.middleware');

router.use(protect);

router.post('/upload', upload.single('file'), documentController.uploadDocument);
router.get('/', documentController.getDocuments);
router.put('/:id/approve', isAdmin, documentController.approveRejectDocument);
router.put('/:id/sign', documentController.signDocument);
router.post('/load/:loadId/bol', documentController.generateBOL);
router.get('/expiring', isAdmin, documentController.getExpiringDocs);

module.exports = router;
