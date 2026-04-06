export type Message = {
  id: number;
  content: string;
  sent_at: string; // ISO
  sender_id: number;
};

function dayKey(iso: string) {
  const d = new Date(iso);
  // только YYYY-MM-DD
  return d.toISOString().slice(0, 10);
}

export default function MessageList({
  meId,
  messages,
}: {
  meId?: number | null;
  messages: Message[];
}) {
  const groups: Record<string, Message[]> = {};
  for (const m of messages) {
    const k = dayKey(m.sent_at);
    (groups[k] ||= []).push(m);
  }
  const keys = Object.keys(groups).sort();

  return (
    <div className="space-y-6">
      {keys.map((k) => (
        <div key={k}>
          <div className="text-center text-xs text-gray-500 my-2">
            {new Date(k).toLocaleDateString()}
          </div>
          <div className="space-y-2">
            {groups[k].map((m) => {
              const mine = meId && m.sender_id === meId;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                      mine ? 'bg-blue-600 text-white' : 'bg-gray-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap break-words">{m.content}</div>
                    <div className={`text-[10px] mt-1 ${mine ? 'text-blue-100' : 'text-gray-500'}`}>
                      {new Date(m.sent_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
