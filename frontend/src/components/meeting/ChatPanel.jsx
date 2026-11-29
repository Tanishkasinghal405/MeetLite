import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../../utils/format.js';

export default function ChatPanel({ messages, selfId, connected, onSend }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    if (await onSend(text)) setText(''); // the text is kept if sending fails
    setSending(false);
  };

  return (
    <>
      <ul className="chat-list" ref={listRef}>
        {!messages.length && <li className="muted chat-empty">No messages yet. Say hello!</li>}
        {messages.map((m) => (
          <li key={m.id} className={`bubble ${m.senderId === selfId ? 'mine' : ''}`}>
            <div className="bubble-meta">
              <strong>{m.senderId === selfId ? 'You' : m.senderName}</strong>
              <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
            </div>
            {/* React escapes text, so HTML in a message is shown, never executed. */}
            <p>{m.text}</p>
          </li>
        ))}
      </ul>
      <form className="chat-form" onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000}
          placeholder="Type a message" aria-label="Message" />
        <button className="btn btn-primary" disabled={!connected || sending || !text.trim()}>Send</button>
      </form>
    </>
  );
}
