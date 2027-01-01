const WebSocket = require('ws');
const Y = require('yjs');
const Document = require('../models/DocumentNode');
const { validateAst, generateId } = require('../validators/ast');

const PORT = process.env.WS_PORT || 5001;
const wss = new WebSocket.Server({ port: PORT });

const saveTimers = new Map();
const locks = new Map(); // docId -> Map(blockId -> { userId, expiry })

let setupWSConnection = null;

// Load ESM utility asynchronously
import('@y/websocket-server/utils').then((mod) => {
  setupWSConnection = mod.setupWSConnection;
  console.log('Yjs WebSocket utils loaded');
}).catch((err) => {
  console.error('Failed to load Yjs utils:', err.message);
});

function scheduleSave(docId, ydoc) {
  if (saveTimers.has(docId)) clearTimeout(saveTimers.get(docId));

  saveTimers.set(docId, setTimeout(async () => {
    try {
      const yFragment = ydoc.getXmlFragment('blocks');
      const root = { nodeId: 'root', type: 'document', text: '', children: [] };

      yFragment.forEach((el) => {
        if (el instanceof Y.XmlElement) {
          root.children.push({
            nodeId: el.getAttribute('nodeId') || generateId(),
            type: el.getAttribute('type') || 'paragraph',
            text: el.toString(),
            level: el.getAttribute('level') ? Number(el.getAttribute('level')) : undefined,
            lang: el.getAttribute('lang') || undefined,
            children: []
          });
        }
      });

      validateAst(root);
      await Document.findByIdAndUpdate(docId, { root });
    } catch (err) {
      console.error(`Save error for ${docId}:`, err.message);
    }
  }, 400));
}

async function initRoomFromDb(docId, ydoc) {
  const yFragment = ydoc.getXmlFragment('blocks');

  if (yFragment.length > 0) return; // already initialized

  try {
    const doc = await Document.findById(docId);
    if (!doc) return;

    (doc.root.children || []).forEach((node) => {
      const yEl = new Y.XmlElement(node.type || 'paragraph');
      yEl.setAttribute('nodeId', node.nodeId || generateId());
      yEl.setAttribute('type', node.type || 'paragraph');
      if (node.level) yEl.setAttribute('level', String(node.level));
      if (node.lang) yEl.setAttribute('lang', node.lang);
      if (node.text) yEl.insert(0, [new Y.XmlText(node.text)]);
      yFragment.insert(yFragment.length, [yEl]);
    });
  } catch (err) {
    console.error('Init from DB error:', err.message);
  }
}

wss.on('connection', async (ws, req) => {
  // Wait until setupWSConnection is loaded
  if (!setupWSConnection) {
    await new Promise((resolve) => {
      const check = setInterval(() => {
        if (setupWSConnection) {
          clearInterval(check);
          resolve();
        }
      }, 50);
    });
  }

  const url = new URL(req.url, 'http://localhost');
  const docId = url.searchParams.get('docId') || url.pathname.replace(/^\/+/, '');
  const userId = url.searchParams.get('userId') || generateId();

  if (!docId) {
    ws.send(JSON.stringify({ error: 'docId is required' }));
    ws.close();
    return;
  }

  // Let y-websocket handle Yjs sync protocol
  setupWSConnection(ws, req, { docName: docId, gc: true });

  // Grab the Y.Doc from the package's internal map
  const { docs } = await import('@y/websocket-server/utils');
  const ydoc = docs.get(docId);

  if (ydoc) {
    await initRoomFromDb(docId, ydoc);

    if (!ydoc._saveHooked) {
      ydoc._saveHooked = true;
      ydoc.on('update', () => scheduleSave(docId, ydoc));
    }
  }

  // Handle JSON lock messages
  ws.on('message', (msg) => {
    try {
      const data = JSON.parse(msg.toString());

      if (data.type === 'lock') {
        const blockId = data.blockId;
        const lockMap = locks.get(docId) || new Map();
        if (!locks.has(docId)) locks.set(docId, lockMap);

        const existing = lockMap.get(blockId);
        if (!existing || existing.expiry < Date.now()) {
          lockMap.set(blockId, { userId, expiry: Date.now() + 30000 });
          broadcastJson({ type: 'lock-granted', blockId, userId });
        } else {
          ws.send(JSON.stringify({ type: 'lock-denied', blockId, userId: existing.userId }));
        }
      }
    } catch {
      // Binary Yjs messages are handled by setupWSConnection
    }
  });
});

function broadcastJson(payload) {
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  });
}

console.log(`Yjs WebSocket server running on ws://localhost:${PORT}`);