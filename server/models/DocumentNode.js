const mongoose = require('mongoose');

const documentNodeSchema = new mongoose.Schema({
  nodeId: { type: String, required: true },
  type: { type: String, enum: ['heading', 'paragraph', 'code', 'list', 'quote', 'divider'], required: true },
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
  const seen = new Set();
  function walk(node, depth) {
    if (depth > 20) throw new Error('AST depth exceeded');
    if (!node.nodeId) node.nodeId = new mongoose.Types.ObjectId().toString();
    if (seen.has(node.nodeId)) throw new Error('Duplicate nodeId');
    seen.add(node.nodeId);
    (node.children || []).forEach((child, i) => {
      child.parentId = node.nodeId;
      child.order = i;
      walk(child, depth + 1);
    });
  }
  walk(this.root, 0);
  next();
});

module.exports = mongoose.model('Document', documentSchema);