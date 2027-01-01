import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';

function BlockEditor({ docId, onBack }) {
  const [blocks, setBlocks] = useState([]);
  const [status, setStatus] = useState('connecting');
  const ydocRef = useRef(null);
  const providerRef = useRef(null);

  useEffect(() => {
    if (!docId) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    // Connect to Yjs WebSocket server on port 5001
    const provider = new WebsocketProvider(
      'ws://localhost:5001',
      docId,
      ydoc
    );
    providerRef.current = provider;

    provider.on('status', (event) => {
      setStatus(event.status); // 'connected' or 'disconnected'
    });

    const yFragment = ydoc.getXmlFragment('blocks');

    const updateBlocksFromY = () => {
      const list = [];
      yFragment.forEach((el) => {
        if (el instanceof Y.XmlElement) {
          list.push({
            nodeId: el.getAttribute('nodeId'),
            type: el.getAttribute('type') || 'paragraph',
            text: el.toString()
          });
        }
      });
      setBlocks(list);
    };

    yFragment.observeDeep(updateBlocksFromY);
    updateBlocksFromY();

    return () => {
      yFragment.unobserveDeep(updateBlocksFromY);
      provider.destroy();
      ydoc.destroy();
    };
  }, [docId]);

  const updateBlockText = (index, newText) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const yFragment = ydoc.getXmlFragment('blocks');
    const el = yFragment.get(index);
    if (el instanceof Y.XmlElement) {
      // Replace content inside the XmlElement
      const currentText = el.toString();
      if (currentText !== newText) {
        el.delete(0, el.length);
        el.insert(0, [new Y.XmlText(newText)]);
      }
    }
  };

  return (
    <div style={{ maxWidth: 800, margin: '30px auto', fontFamily: 'sans-serif' }}>
      <button onClick={onBack} style={{ marginBottom: 16, padding: 6 }}>
        ← Back to list
      </button>
      <p>
        <strong>Document ID:</strong> <code>{docId}</code> |{' '}
        <strong>Status:</strong> {status}
      </p>

      {blocks.length === 0 && <p>No blocks yet. Connecting...</p>}

      {blocks.map((block, idx) => (
        <div key={block.nodeId || idx} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: '#666' }}>
            {block.type.toUpperCase()} ({block.nodeId})
          </div>
          <textarea
            value={block.text}
            onChange={(e) => updateBlockText(idx, e.target.value)}
            rows={block.type === 'code' ? 4 : 2}
            style={{
              width: '100%',
              padding: 8,
              fontFamily: block.type === 'code' ? 'monospace' : 'inherit'
            }}
          />
        </div>
      ))}
    </div>
  );
}

export default BlockEditor;