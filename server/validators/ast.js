function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function validateAst(node, depth = 0, seen = new Set()) {
  if (!node || typeof node !== 'object') {
    throw new Error('AST node must be an object');
  }
  if (depth > 20) {
    throw new Error('AST depth exceeded');
  }
  const validTypes = ['heading', 'paragraph', 'code', 'list', 'quote', 'divider', 'document'];
  if (!validTypes.includes(node.type)) {
    throw new Error(`Invalid node type: ${node.type}`);
  }
  if (!node.nodeId) {
    node.nodeId = generateId();
  }
  if (seen.has(node.nodeId)) {
    throw new Error('Duplicate nodeId');
  }
  seen.add(node.nodeId);

  if (node.children) {
    if (!Array.isArray(node.children)) {
      throw new Error('children must be an array');
    }
    node.children.forEach((child, index) => {
      child.parentId = node.nodeId;
      child.order = index;
      validateAst(child, depth + 1, seen);
    });
  }
  return node;
}

module.exports = { validateAst, generateId };