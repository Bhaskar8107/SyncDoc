const express = require('express');
const router = express.Router();
const Document = require('../models/DocumentNode');
const { validateAst, generateId } = require('../validators/ast');

// GET /api/documents - list all documents
router.get('/', async (req, res) => {
  try {
    const docs = await Document.find({}, 'title createdAt updatedAt').sort({ updatedAt: -1 });
    res.json(docs);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/documents - create a new document
router.post('/', async (req, res) => {
  try {
    const { title, root } = req.body;
    const initialRoot = root || {
      nodeId: generateId(),
      type: 'document',
      text: '',
      children: [
        { nodeId: generateId(), type: 'paragraph', text: '', children: [] }
      ]
    };
    const doc = new Document({ title: title || 'Untitled', root: initialRoot });
    await doc.save();
    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/documents/:id - get one document
router.get('/:id', async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/documents/:id - update AST tree
router.put('/:id', async (req, res) => {
  try {
    const { root } = req.body;
    validateAst(root);
    const doc = await Document.findByIdAndUpdate(
      req.params.id,
      { root },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    res.json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;