const mongoose = require('mongoose');
const { validateAst } = require('../validators/ast');

const documentNodeSchema = new mongoose.Schema({
  nodeId: { type: String, required: true },
  type: { type: String, enum: ['heading', 'paragraph', 'code', 'list', 'quote', 'divider', 'document'], required: true },
  text: { type: String, default: '' },
  level: { type: Number },
  lang: { type: String },
  parentId: { type: String, default: null },
  order: { type: Number, default: 0 },
  children: [this]
}, { _id: false });

const documentSchema = new mongoose.Schema({
  title: { type: String, required: true },
  root: { type: documentNodeSchema, required: true },
  yjsSnapshot: { type: Buffer }
}, { timestamps: true });

documentSchema.pre('save', function(next) {
  try {
    validateAst(this.root);
    next();
  } catch (err) {
    next(err);
  }
});

module.exports = mongoose.model('Document', documentSchema);