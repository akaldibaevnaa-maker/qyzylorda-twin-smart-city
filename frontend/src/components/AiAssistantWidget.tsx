import React, { useState } from 'react';
import { Sparkles, Send, Navigation, AlertCircle } from 'lucide-react';
import { Lang } from '../types';
import { TRANSLATIONS } from '../i18n/translations';
import { api } from '../api/client';

interface Props {
  lang: Lang;
  scenarioId: string;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
}

export const AiAssistantWidget: React.FC<Props> = ({ lang, scenarioId, onFlyTo }) => {
  const t = TRANSLATIONS[lang];
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<any | null>(null);

  const presets =
    lang === 'kk'
      ? [
          'Жаңа өткелден қай кварталдар ұтады?',
          'Қай мектеп артық жүктемемен қалады?',
          'Аялдаманы көшіргеннен кейін неге тұрғындардың бір бөлігі ұзақ жүреді?',
        ]
      : [
          'Какие кварталы выиграют от нового перехода?',
          'Какая школа останется перегруженной?',
          'Почему после переноса остановки часть жителей стала идти дольше?',
        ];

  const handleAsk = async (qText?: string) => {
    const finalQ = (qText ?? query).trim();
    if (!finalQ) return;
    if (qText) setQuery(qText);
    setLoading(true);
    try {
      const res = await api.askAssistant(finalQ, scenarioId, lang);
      setResponse(res);
    } catch (e: any) {
      setResponse({ answer: e.message, targets: [], missing_data: [] });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="qt-card border border-teal-500/40 rounded-xl p-3 space-y-2.5 text-xs shadow-sm">
      <div className="flex items-center gap-1.5 font-semibold text-teal-600">
        <Sparkles className="w-4 h-4" />
        <span>{t.aiAssistantTitle}</span>
      </div>

      <div className="flex flex-wrap gap-1">
        {presets.map((p, i) => (
          <button
            key={i}
            onClick={() => handleAsk(p)}
            className="text-left text-[11px] px-2 py-1 rounded-lg qt-card-soft hover:bg-teal-500/10 border transition"
          >
            {p}
          </button>
        ))}
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
          placeholder={t.askPlaceholder}
          className="flex-1 qt-input border rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-teal-500"
        />
        <button
          disabled={loading || !query.trim()}
          onClick={() => handleAsk()}
          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-semibold flex items-center gap-1"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>

      {loading && (
        <div className="qt-muted animate-pulse">
          {lang === 'kk' ? 'Есептелген деректер талдануда...' : 'Анализ рассчитанных показателей...'}
        </div>
      )}

      {response && !loading && (
        <div className="qt-card-soft border rounded-lg p-2.5 space-y-2">
          <div className="whitespace-pre-line leading-relaxed">{response.answer}</div>
          {response.missing_data?.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lang === 'kk' ? 'Жетіспейтін деректер: ' : 'Недостающие данные: '}
                {response.missing_data.join(', ')}
              </span>
            </div>
          )}
          {response.targets?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800">
              {response.targets.map((tg: any) => (
                <button
                  key={tg.id}
                  onClick={() => onFlyTo(tg.lon, tg.lat, 16.0)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 font-medium text-[11px]"
                >
                  <Navigation className="w-3 h-3" />
                  {lang === 'kk' ? tg.name_kk : tg.name_ru}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
