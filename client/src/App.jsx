import { useEffect, useState } from 'react';
import BlockEditor from './BlockEditor';

function App() {
  const [docs, setDocs] = useState([]);
  const [title, setTitle] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(null);

  const loadDocs = async () => {
    const res = await fetch('/api/documents');
    const data = await res.json();
    setDocs(data);
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const createDoc = async () => {
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title || 'Untitled' })
    });
    if (res.ok) {
      setTitle('');
      loadDocs();
    }
  };

  if (selectedDocId) {
    return (
      <BlockEditor
        docId={selectedDocId}
        onBack={() => setSelectedDocId(null)}
      />
    );
  }

  return (
    <div style={{ maxWidth: 700, margin: '40px auto', fontFamily: 'sans-serif' }}>
      <h1>SyncDoc</h1>
      <div style={{ marginBottom: 20 }}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New document title"
          style={{ padding: 8, width: 300, marginRight: 8 }}
        />
        <button onClick={createDoc} style={{ padding: 8 }}>
          Create Document
        </button>
      </div>
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {docs.map((d) => (
          <li
            key={d._id}
            style={{
              marginBottom: 10,
              padding: 10,
              border: '1px solid #ddd',
              borderRadius: 6,
              cursor: 'pointer'
            }}
            onClick={() => setSelectedDocId(d._id)}
          >
            <strong>{d.title}</strong> — <code>{d._id}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default App;