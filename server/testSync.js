const WebSocket = require('ws');
const Y = require('yjs');

const DOC_ID = process.argv[2];
if (!DOC_ID) {
  console.error('Usage: node testSync.js <DOCUMENT_ID>');
  process.exit(1);
}

const url = `ws://localhost:5001?docId=${DOC_ID}&userId=test`;

const wsA = new WebSocket(url);
const ydocA = new Y.Doc();

const wsB = new WebSocket(url);
const ydocB = new Y.Doc();

let connected = 0;

wsA.on('open', () => {
  connected++;
  if (connected === 2) runTest();
});

wsB.on('open', () => {
  connected++;
  if (connected === 2) runTest();
});

wsA.on('message', (msg) => {
  try {
    const data = JSON.parse(msg.toString());
    console.log('[Client A JSON]', data);
  } catch {
    Y.applyUpdate(ydocA, new Uint8Array(msg));
  }
});

wsB.on('message', (msg) => {
  try {
    const data = JSON.parse(msg.toString());
    console.log('[Client B JSON]', data);
  } catch {
    Y.applyUpdate(ydocB, new Uint8Array(msg));
  }
});

ydocA.on('update', (update) => {
  if (wsA.readyState === WebSocket.OPEN) {
    wsA.send(Buffer.from(update));
  }
});

ydocB.on('update', (update) => {
  if (wsB.readyState === WebSocket.OPEN) {
    wsB.send(Buffer.from(update));
  }
});

function runTest() {
  console.log('Both clients connected. Testing concurrent edits...');

  // FIX: Use index 0 for both, and use Y.XmlElement correctly
  const fragA = ydocA.getXmlFragment('blocks');
  const elA = new Y.XmlElement('paragraph');
  elA.setAttribute('nodeId', 'block-a-1');
  elA.setAttribute('type', 'paragraph');
  elA.insert(0, [new Y.XmlText('Hello from Client A')]);
  fragA.insert(0, [elA]); // always insert at 0 for the first block

  const fragB = ydocB.getXmlFragment('blocks');
  const elB = new Y.XmlElement('code');
  elB.setAttribute('nodeId', 'block-b-1');
  elB.setAttribute('type', 'code');
  elB.insert(0, [new Y.XmlText('console.log("Hi from B")')]);
  fragB.insert(0, [elB]); // FIX: changed from 1 to 0

  // Test block lock
  wsA.send(JSON.stringify({ type: 'lock', blockId: 'block-a-1', userId: 'user-A' }));

  setTimeout(() => {
    console.log('--- Client A final state ---');
    console.log(fragA.toString());
    console.log('--- Client B final state ---');
    console.log(fragB.toString());
    console.log('--- Sync check:', fragA.toString() === fragB.toString() ? 'PASS' : 'FAIL');
    wsA.close();
    wsB.close();
    process.exit(0);
  }, 2000);
}