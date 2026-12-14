import React, { useCallback, useEffect, useState } from 'react';
import {
  Brain,
  Check,
  Edit3,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserCheck
} from 'lucide-react';

const QUICK_PROMPTS = [
  {
    en: 'I live near Ultadanga and usually commute to Sector V.',
    bn: 'আমি উল্টোডাঙার কাছে থাকি এবং সাধারণত সেক্টর ৫-এ যাতায়াত করি।'
  },
  {
    en: 'I prefer AC or less-crowded buses even if the fare is slightly higher.',
    bn: 'ভাড়া একটু বেশি হলেও আমি এসি বা কম ভিড়ের বাস পছন্দ করি।'
  },
  {
    en: 'What do you remember about my commute?',
    bn: 'আমার যাতায়াত সম্পর্কে তুমি কী মনে রেখেছ?'
  },
  {
    en: 'Which bus goes from Ultadanga to Howrah?',
    bn: 'উল্টোডাঙা থেকে হাওড়া কোন বাস যায়?'
  }
];

export function MorAssistantTab({ lang, session, onOpenSignIn }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const [memories, setMemories] = useState([]);
  const [spaceName, setSpaceName] = useState('');
  const [loadingMemories, setLoadingMemories] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');

  const fetchMemories = useCallback(async () => {
    if (!session) return;
    setLoadingMemories(true);
    setMemoryStatus('');
    try {
      const res = await fetch('/api/memory', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) {
        setMemoryStatus(data.error || 'Could not load memories.');
        return;
      }
      setSpaceName(data.space || '');
      setMemories(Array.isArray(data.memories) ? data.memories : []);
    } catch {
      setMemoryStatus('Network error while loading Geniffy memories.');
    } finally {
      setLoadingMemories(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      fetchMemories();
    } else {
      setMemories([]);
      setSpaceName('');
    }
  }, [session, fetchMemories]);

  const sendMessage = async (textToSend) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || sending) return;
    if (!session) {
      onOpenSignIn?.();
      return;
    }

    setChatError('');
    setSending(true);
    setMessages((prev) => [...prev, { role: 'user', content: clean }]);
    if (textToSend === undefined) setInput('');

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: clean })
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(
          data.requestId
            ? `${data.error} (Request ID: ${data.requestId})`
            : data.error || 'Assistant request failed.'
        );
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          hasMemory: data.hasMemory,
          briefing: data.briefing,
          provider: data.provider,
          savedSourceId: data.savedSourceId
        }
      ]);
      fetchMemories();
    } catch {
      setChatError('Failed to reach Mor Assistant server.');
    } finally {
      setSending(false);
    }
  };

  const handleCorrectMemory = async (id) => {
    const clean = editText.trim();
    if (!clean) return;
    setMemoryStatus('');
    try {
      const res = await fetch('/api/memory/correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, text: clean })
      });
      const data = await res.json();
      if (!res.ok) {
        setMemoryStatus(data.error || 'Failed to correct memory.');
        return;
      }
      setEditingId(null);
      setEditText('');
      setMemoryStatus('Memory corrected in Geniffy.');
      fetchMemories();
    } catch {
      setMemoryStatus('Network error while correcting memory.');
    }
  };

  const handleForgetMe = async () => {
    if (!session) return;
    const confirmed = window.confirm(
      lang === 'bn'
        ? 'আপনার সমস্ত সংরক্ষিত Geniffy মেমরি মুছে ফেলতে চান? এটি ফেরানো যাবে না।'
        : 'Erase all Geniffy memories for your account? This cannot be undone.'
    );
    if (!confirmed) return;

    setMemoryStatus('');
    try {
      const res = await fetch('/api/memory/forget', {
        method: 'POST',
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) {
        setMemoryStatus(data.error || 'Failed to forget space.');
        return;
      }
      setMemories([]);
      setMessages([]);
      setMemoryStatus(`Erased Geniffy space (${data.space}).`);
    } catch {
      setMemoryStatus('Network error while erasing Geniffy space.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 10
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} color="#c2410c" />
              {lang === 'bn' ? 'মোড় এআই (Geniffy মেমরি সহ)' : 'Mor AI Commuter Assistant (Geniffy Memory)'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#475569' }}>
              {lang === 'bn'
                ? 'প্রতিটি উত্তরের আগে আপনার পছন্দের রুট ও তথ্য মনে করে এবং শুধু আপনার কথাগুলো সংরক্ষণ করে।'
                : 'Recalls your personal commute notes before answering, and saves only your messages to your private Geniffy space.'}
            </p>
          </div>
          {session && spaceName && (
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 999,
                background: '#fff7ed',
                color: '#9a3412',
                border: '1px solid #fed7aa'
              }}
            >
              Space: {spaceName}
            </span>
          )}
        </div>

        {!session ? (
          <div
            style={{
              padding: 16,
              borderRadius: 12,
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap'
            }}
          >
            <div style={{ fontSize: '0.88rem', color: '#334155' }}>
              {lang === 'bn'
                ? 'ব্যক্তিগত মেমরি ব্যবহার করতে প্রথমে সাইন ইন করুন। সাইন ইন করলে আপনার নিজস্ব Geniffy স্পেস তৈরি হবে।'
                : 'Sign in first so Mor can create your isolated Geniffy memory space (user_<id>) and recall your preferences across sessions.'}
            </div>
            <button type="button" className="btn-primary" onClick={onOpenSignIn}>
              <UserCheck size={15} />
              {lang === 'bn' ? 'সাইন ইন করুন' : 'Sign In to Start'}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {QUICK_PROMPTS.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="btn-ghost"
                  style={{ fontSize: '0.76rem', padding: '5px 10px' }}
                  onClick={() => sendMessage(lang === 'bn' ? qp.bn : qp.en)}
                >
                  {lang === 'bn' ? qp.bn : qp.en}
                </button>
              ))}
            </div>

            <div
              style={{
                minHeight: 300,
                maxHeight: 460,
                overflowY: 'auto',
                padding: 14,
                borderRadius: 12,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                marginBottom: 12
              }}
            >
              {messages.length === 0 && (
                <div style={{ color: '#64748b', fontSize: '0.85rem', textAlign: 'center', margin: 'auto 0' }}>
                  {lang === 'bn'
                    ? 'আপনার পছন্দের বাস, স্টপ বা যাতায়াত সম্পর্কে কিছু বলুন — পরের বার ফিরে এলে আমি মনে রাখব।'
                    : 'Tell Mor about your daily commute, preferred stops, or bus preferences. Come back later in a new session to see Geniffy recall it.'}
                </div>
              )}
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    padding: '9px 12px',
                    borderRadius: 12,
                    background: m.role === 'user' ? '#c2410c' : '#ffffff',
                    color: m.role === 'user' ? '#ffffff' : '#0f172a',
                    border: m.role === 'user' ? 'none' : '1px solid #e2e8f0',
                    fontSize: '0.88rem',
                    whiteSpace: 'pre-wrap'
                  }}
                >
                  <div>{m.content}</div>
                  {m.role === 'assistant' && (
                    <div
                      style={{
                        marginTop: 6,
                        paddingTop: 6,
                        borderTop: '1px solid #f1f5f9',
                        fontSize: '0.72rem',
                        color: '#64748b',
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap'
                      }}
                    >
                      <span>{m.hasMemory ? 'Geniffy memory recalled' : 'No prior user memory yet'}</span>
                      {m.savedSourceId && <span>• User turn saved</span>}
                    </div>
                  )}
                  {m.role === 'assistant' && m.hasMemory && m.briefing && (
                    <div
                      style={{
                        marginTop: 5,
                        padding: '5px 8px',
                        borderRadius: 8,
                        background: '#fff7ed',
                        border: '1px solid #fed7aa',
                        fontSize: '0.73rem',
                        color: '#9a3412'
                      }}
                    >
                      <strong>&lt;memory&gt; recalled:</strong> {m.briefing}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {chatError && (
              <div style={{ color: '#b91c1c', fontSize: '0.82rem', fontWeight: 600, marginBottom: 8 }}>
                {chatError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                className="text-input"
                style={{ flex: 1 }}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'আপনার রুট বা পছন্দের কথা লিখুন...'
                    : 'Ask about Kolkata buses or share a commute preference...'
                }
              />
              <button type="submit" className="btn-primary" disabled={sending}>
                <Send size={15} />
                {sending ? (lang === 'bn' ? 'পাঠানো হচ্ছে...' : 'Sending...') : lang === 'bn' ? 'পাঠান' : 'Send'}
              </button>
            </form>
          </>
        )}
      </section>

      {session && (
        <section className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 10
            }}
          >
            <h3 style={{ margin: 0, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 7 }}>
              <Brain size={16} color="#0369a1" />
              {lang === 'bn' ? 'সংরক্ষিত Geniffy মেমরি' : 'Saved Geniffy Memories'}
            </h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-ghost" onClick={fetchMemories} disabled={loadingMemories}>
                <RefreshCw size={14} />
                {loadingMemories ? 'Loading...' : 'Refresh'}
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                onClick={handleForgetMe}
              >
                <Trash2 size={14} />
                {lang === 'bn' ? 'সব ভুলে যাও (Forget Me)' : 'Forget Me'}
              </button>
            </div>
          </div>

          {memoryStatus && (
            <div style={{ fontSize: '0.8rem', color: '#0369a1', fontWeight: 600, marginBottom: 8 }}>
              {memoryStatus}
            </div>
          )}

          {memories.length === 0 ? (
            <div style={{ fontSize: '0.83rem', color: '#64748b' }}>
              {lang === 'bn'
                ? 'এখনো কোনো শেখা মেমরি নেই। চ্যাটে কিছু বলুন — শেখা সম্পন্ন হতে এক মিনিট পর্যন্ত সময় লাগতে পারে।'
                : 'No learned memories yet. Send a message above (Geniffy learning can take up to a minute).'}
            </div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {memories.map((mem) => (
                <li
                  key={mem.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap'
                  }}
                >
                  {editingId === mem.id ? (
                    <div style={{ display: 'flex', gap: 6, flex: 1, flexWrap: 'wrap' }}>
                      <input
                        className="text-input"
                        style={{ flex: 1, minWidth: 200 }}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => handleCorrectMemory(mem.id)}
                      >
                        <Check size={14} />
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          setEditingId(null);
                          setEditText('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: '0.84rem', color: '#0f172a', flex: 1 }}>
                        {mem.text}
                        {mem.kind && (
                          <span style={{ marginLeft: 8, fontSize: '0.72rem', color: '#64748b' }}>
                            [{mem.kind}]
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                        onClick={() => {
                          setEditingId(mem.id);
                          setEditText(mem.text);
                        }}
                      >
                        <Edit3 size={13} />
                        Correct
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
