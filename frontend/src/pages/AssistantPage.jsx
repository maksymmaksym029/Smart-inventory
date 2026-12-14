import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button, ErrorNote, inputCls } from '../ui.jsx';

const SUGGESTIONS = {
  CUSTOMER: ['assistant.s.customer1', 'assistant.s.customer2', 'assistant.s.customer3'],
  STAFF: ['assistant.s.staff1', 'assistant.s.staff2', 'assistant.s.staff3'],
};
SUGGESTIONS.MANAGER = SUGGESTIONS.STAFF;

export default function AssistantPage({ call, session }) {
  const { t, errText } = useI18n();
  // wiadomość powitalna jest tłumaczona przy renderowaniu, więc zmienia się razem z językiem
  const [messages, setMessages] = useState([{ role: 'assistant', greeting: true }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);

  async function send(text) {
    const message = (text ?? input).trim();
    if (!message || busy) return;
    setInput('');
    setError('');
    setMessages((m) => [...m, { role: 'user', content: message }]);
    setBusy(true);
    try {
      const data = await call('/assistant/chat', {
        method: 'POST',
        body: { message, sessionId: sessionId ?? undefined },
      });
      setSessionId(data.sessionId);
      setMessages((m) => [...m, { role: 'assistant', content: data.answer, mode: data.mode }]);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t('nav.assistant')} className="mx-auto max-w-2xl">
      <h1 className="sr-only">{t('nav.assistant')}</h1>

      <div className="mb-3 flex flex-wrap gap-2">
        {SUGGESTIONS[session.user.role].map((key) => (
          <Button key={key} variant="secondary" disabled={busy} onClick={() => send(t(key))}>{t(key)}</Button>
        ))}
      </div>

      <div className="h-[28rem] space-y-3 overflow-y-auto rounded-lg border border-steel bg-surface p-4" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={`max-w-[85%] whitespace-pre-line rounded-md px-3 py-2 text-sm ${
                m.role === 'user' ? 'bg-pine text-onaccent' : 'border border-steel bg-paper'
              }`}
            >
              {m.greeting ? t('assistant.greeting') : m.content}
              {m.mode === 'kb' && <p className="mt-2 text-xs text-muted">{t('assistant.kbNote')}</p>}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-muted">{t('assistant.thinking')}</p>}
        <div ref={endRef} />
      </div>

      <div className="mt-3"><ErrorNote message={error} /></div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          className={inputCls}
          value={input}
          maxLength={500}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('assistant.placeholder')}
          aria-label={t('assistant.inputLabel')}
        />
        <Button type="submit" disabled={busy || !input.trim()}>{t('assistant.send')}</Button>
      </form>
    </section>
  );
}
