'use client';

import { useState, useRef, useEffect } from 'react';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  time: string;
}

export function AIChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      sender: 'ai',
      text: 'Γεια σου! Είμαι ο FocusAssistant AI συνδεδεμένος ζωντανά. Πώς μπορώ να σε βοηθήσω με τα tasks σου σήμερα;',
      time: 'Τώρα',
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isTyping) return;

    const userText = input;
    const userMessage: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: userText,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: userText }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Κάτι πήγε στραβά...');
      }

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: data.reply,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error: any) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: `⚠️ Σφάλμα: ${error.message || 'Αποτυχία σύνδεσης με το AI Node.'}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="bg-slate-900/30 border border-slate-800 rounded-2xl flex flex-col h-[320px] overflow-hidden">
      {/* Chat Header */}
      <div className="p-3 bg-slate-900/50 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Focus Copilot Live v2.0</span>
        </div>
        <span className="text-[9px] font-mono text-cyan-500/80 bg-cyan-500/5 px-1.5 py-0.5 rounded border border-cyan-500/10">Gemini 3.5 Node Active</span>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 scrollbar-thin scrollbar-thumb-slate-800">
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex flex-col max-w-[80%] ${msg.sender === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'}`}
          >
            <div
              className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-cyan-500 text-slate-950 font-medium rounded-tr-none'
                  : 'bg-slate-950 border border-slate-800 text-slate-200'
              }`}
            >
              {msg.text}
            </div>
            <span className="text-[8px] text-slate-600 mt-1 font-mono">{msg.time}</span>
          </div>
        ))}
        
        {isTyping && (
          <div className="text-[10px] text-slate-500 font-mono italic animate-pulse flex items-center gap-1">
            <span>🤖</span> Το Gemini επεξεργάζεται το μήνυμα...
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Form */}
      <form onSubmit={handleSend} className="p-2 bg-slate-950 border-t border-slate-800 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          disabled={isTyping}
          placeholder={isTyping ? "Περίμενε την απάντηση..." : "Γράψε ένα μήνυμα στον live βοηθό..."}
          className="flex-1 bg-slate-900/50 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-sans text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isTyping}
          className="px-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
        >
          {isTyping ? '...' : 'Στείλε'}
        </button>
      </form>
    </div>
  );
}