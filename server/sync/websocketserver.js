const WebSocket = require('ws');
const Y = require('yjs');
const Document = require('../models/DocumentNode');
const { validateAst, generateId } = require('../validators/ast');

const PORT = process.env.WS_PORT || 5001;
const wss = new WebSocket.Server({ port: PORT });

const rooms = new Map();

function yFragmentToAst(ydoc) {
  const yFragment = ydoc.getXmlFragment('blocks');
  const root = { nodeId: 'root', type: 'document', text: '', children: [] };

  yFragment.forEach((yElement) => {
    if (yElement instanceof Y.XmlElement) {
      const node = {
        nodeId: yElement.getAttribute('nodeId') || generateId(),
        type: yElement.getAttribute('type') || 'paragraph',
        text: yElement.toString(),
        level: yElement.getAttribute('level') ? Number(yElement.getAttribute('level')) : undefined,
        lang: yElement.getAttribute('lang') || undefined,
        children: []
      };
      root.children.push(node);
    }
  });

  return root;
}

function astToYFragment(ast, ydoc) {
  const yFragment = ydoc.getXmlFragment('blocks');
  if (yFragment.length > 0) return;

  (ast.children || []).forEach((node) => {
    const yEl = new Y.XmlElement(node.type || 'paragraph');
    yEl.setAttribute('nodeId', node.nodeId || generateId());
    yEl.setAttribute('type', node.type || 'paragraph');
    if (node.level) yEl.setAttribute('level', String(node.level));
    if (node.lang) yEl.setAttribute('lang', node.lang);
    if (node.text) {
      yEl.insert(0, [new Y.XmlText(node.text)]);
    }
    yFragment.insert(yFragment.length, [yEl]);
  });
}

function scheduleSave(docId, room) {
  if (room.saveTimer) clearTimeout(room.saveTimer);
  room.saveTimer = setTimeout(async () => {
    try {
      const ast = yFragmentToAst(room.ydoc);
      validateAst(ast);
      await Document.findByIdAndUpdate(docId, { root: ast });
    } catch (err) {
      console.error(`Save error for ${docId}:`, err.message);
    }
  }, 400);
}

async function loadRoom(docId) {
  const doc = await Document.findById(docId);
  if (!doc) throw new Error('Document not found');

  const ydoc = new Y.Doc();
  astToYFragment(doc.root, ydoc);

  const room = { ydoc, lockMap: new Map(), saveTimer: null };
  rooms.set(docId, room);

  ydoc.on('update', () => {
    scheduleSave(docId, room);
  });

  return room;
}

wss.on('connection', async (ws, req) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const docId = url.searchParams.get('docId');
    const userId = url.searchParams.get('userId') || generateId();

    if (!docId) {
      ws.send(JSON.stringify({ error: 'docId is required' }));
      ws.close();
      return;
    }

    let room = rooms.get(docId);
    if (!room) {
      room = await loadRoom(docId);
    }

    const stateVector = Y.encodeStateAsUpdate(room.ydoc);
    ws.send(stateVector);

    ws.on('message', (msg) => {
      try {
        const text = msg.toString();
        const data = JSON.parse(text);

        if (data.type === 'lock') {
          const existing = room.lockMap.get(data.blockId);
          if (!existing || existing.expiry < Date.now()) {
            room.lockMap.set(data.blockId, {
              userId,
              expiry: Date.now() + 30000
            });
            broadcast({
              type: 'lock-granted',
              blockId: data.blockId,
              userId
            });
          } else {
            ws.send(JSON.stringify({
              type: 'lock-denied',
              blockId: data.blockId,
              userId: existing.userId
            }));
          }
        }
      } catch {
        Y.applyUpdate(room.ydoc, new Uint8Array(msg));
        wss.clients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(msg);
          }
        });
      }
    });

  } catch (err) {
    ws.send(JSON.stringify({ error: err.message }));
    ws.close();
  }
});

function broadcast(payload) {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  });
}

console.log(`Yjs WebSocket server running on ws://localhost:${PORT}`);