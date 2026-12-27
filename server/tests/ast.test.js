const { validateAst } = require('../validators/ast');

describe('AST validation', () => {
  test('valid tree passes', () => {
    const tree = {
      type: 'document',
      children: [
        { type: 'paragraph', text: 'hello' },
        { type: 'heading', level: 1, text: 'Title' }
      ]
    };
    const result = validateAst(tree);
    expect(result.children[0].nodeId).toBeDefined();
    expect(result.children[0].parentId).toBe(result.nodeId);
  });

  test('rejects invalid node type', () => {
    const tree = { type: 'invalid-type' };
    expect(() => validateAst(tree)).toThrow('Invalid node type');
  });

  test('rejects duplicate nodeId', () => {
    const tree = {
      type: 'document',
      nodeId: 'root1',
      children: [
        { type: 'paragraph', nodeId: 'dup' },
        { type: 'paragraph', nodeId: 'dup' }
      ]
    };
    expect(() => validateAst(tree)).toThrow('Duplicate nodeId');
  });

  test('rejects depth over 20', () => {
    let node = { type: 'paragraph' };
    for (let i = 0; i < 22; i++) {
      node = { type: 'document', children: [node] };
    }
    expect(() => validateAst(node)).toThrow('AST depth exceeded');
  });
});