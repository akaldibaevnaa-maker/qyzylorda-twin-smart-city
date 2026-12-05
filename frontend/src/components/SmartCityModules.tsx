import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Navigation,
  Route,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Truck,
  Users,
  Wrench,
  Building2,
  Hospital,
  GraduationCap,
} from 'lucide-react';
import { Lang, Role } from '../types';
import { api } from '../api/client';

const CATEGORY_INFO: Record<string, { ru: string; kk: string; badge: string }> = {
  pothole: { ru: 'Яма / дефект дороги', kk: 'Жол шұңқыры / ақауы', badge: 'bg-rose-500/15 text-rose-700 border-rose-500/40' },
  streetlight: { ru: 'Неисправное освещение', kk: 'Көше жарығының ақауы', badge: 'bg-amber-500/15 text-amber-700 border-amber-500/40' },
  water_leak: { ru: 'Утечка воды / прорыв', kk: 'Су ағу / құбыр жарылуы', badge: 'bg-sky-500/15 text-sky-700 border-sky-500/40' },
  bus_stop_damage: { ru: 'Повреждённая остановка', kk: 'Бүлінген аялдама', badge: 'bg-purple-500/15 text-purple-700 border-purple-500/40' },
};

const STATUS_LABELS: Record<string, { ru: string; kk: string; cls: string }> = {
  submitted: { ru: 'Принята ИИ', kk: 'ЖИ қабылдады', cls: 'bg-slate-500/15 text-slate-700 border-slate-400' },
  grouped: { ru: 'В общем инциденте', kk: 'Ортақ инцидентте', cls: 'bg-sky-500/15 text-sky-700 border-sky-500/40' },
  new: { ru: 'Новый', kk: 'Жаңа', cls: 'bg-amber-500/15 text-amber-700 border-amber-500/40' },
  assigned: { ru: 'Назначена бригада', kk: 'Бригада тағайындалды', cls: 'bg-sky-500/15 text-sky-700 border-sky-500/40' },
  in_progress: { ru: 'В работе', kk: 'Жұмыс үстінде', cls: 'bg-amber-500/20 text-amber-800 border-amber-500/50' },
  resolved: { ru: 'Устранено', kk: 'Жойылды', cls: 'bg-emerald-500/20 text-emerald-700 border-emerald-500/50' },
};

const TRIP_DAY_LABELS: Record<string, { ru: string; kk: string }> = {
  monday: { ru: 'Пн', kk: 'Дс' },
  tuesday: { ru: 'Вт', kk: 'Сс' },
  wednesday: { ru: 'Ср', kk: 'Ср' },
  thursday: { ru: 'Чт', kk: 'Бс' },
  friday: { ru: 'Пт', kk: 'Жм' },
  saturday: { ru: 'Сб', kk: 'Сб' },
  sunday: { ru: 'Вс', kk: 'Жс' },
};

const TRIP_STATUS_LABELS: Record<string, { ru: string; kk: string }> = {
  scheduled: { ru: 'По расписанию', kk: 'Кесте бойынша' },
  pending: { ru: 'В ожидании', kk: 'Күтуде' },
};

// ==================== MODULE 1: «ЖОЛ МЕН ИНФРАҚҰРЫЛЫМ» ====================
export const DefectsModuleView: React.FC<{
  lang: Lang;
  role: Role;
  pickedCoord: { lon: number; lat: number } | null;
  onPickOnMainMap: () => void;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
  onEscalateToJolImpact?: (hint: { address: string; lon: number; lat: number }) => void;
  onDataChanged: () => void;
}> = ({ lang, role, pickedCoord, onPickOnMainMap, onFlyTo, onEscalateToJolImpact, onDataChanged }) => {
  const [data, setData] = useState<any>({ reports: [], suggested_clusters: [], incidents: [] });
  const [address, setAddress] = useState(
    lang === 'kk' ? 'Қорқыт Ата к-сі, 74' : 'ул. Коркыт Ата, 74'
  );
  const [description, setDescription] = useState('');
  const [lon, setLon] = useState('65.4893');
  const [lat, setLat] = useState('44.8565');
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<any | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [crewInput, setCrewInput] = useState(
    lang === 'kk' ? '№1 бригада (Қызылорда Жол қызметі)' : 'Бригада №1 (Дорсервис Кызылорда)'
  );

  useEffect(() => {
    setAddress((prev) => {
      if (prev === 'ул. Коркыт Ата, 74' || prev === 'Қорқыт Ата к-сі, 74') {
        return lang === 'kk' ? 'Қорқыт Ата к-сі, 74' : 'ул. Коркыт Ата, 74';
      }
      return prev;
    });
    setCrewInput((prev) => {
      if (
        prev === 'Бригада №1 (Дорсервис Кызылорда)' ||
        prev === '№1 бригада (Қызылорда Жол қызметі)'
      ) {
        return lang === 'kk' ? '№1 бригада (Қызылорда Жол қызметі)' : 'Бригада №1 (Дорсервис Кызылорда)';
      }
      return prev;
    });
  }, [lang]);

  const isDispatcher = role === 'dispatcher' || role === 'admin' || role === 'analyst';

  const reload = async () => {
    try {
      const res = await api.getDefects();
      setData(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    if (pickedCoord) {
      setLon(String(pickedCoord.lon));
      setLat(String(pickedCoord.lat));
    }
  }, [pickedCoord]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoData(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setErrMsg(null);
    setSubmitting(true);
    try {
      const res = await api.submitDefect({
        lon: parseFloat(lon) || 65.4893,
        lat: parseFloat(lat) || 44.8565,
        address_ru: address,
        address_kk: address,
        description: description.trim(),
        language: lang,
        photo_data: photoData,
      });
      setLastSubmitted(res);
      setDescription('');
      setPhotoData(null);
      setPhotoName(null);
      await reload();
      onDataChanged();
    } catch (err: any) {
      setErrMsg(err?.message || (lang === 'kk' ? 'Өтінім жіберу кезінде қате шықты' : 'Ошибка отправки заявки'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMergeCluster = async (reportIds: string[]) => {
    setErrMsg(null);
    try {
      await api.mergeIncident({ report_ids: reportIds, priority: 'high', assigned_crew: crewInput });
      await reload();
      onDataChanged();
    } catch (err: any) {
      setErrMsg(err?.message || (lang === 'kk' ? 'Біріктіру кезінде қате шықты' : 'Ошибка объединения'));
    }
  };

  const handleStatusChange = async (incId: string, status: string) => {
    setErrMsg(null);
    try {
      await api.updateIncidentStatus(incId, status);
      await reload();
      onDataChanged();
    } catch (err: any) {
      setErrMsg(err?.message || (lang === 'kk' ? 'Мәртебені жаңарту қатесі' : 'Ошибка обновления статуса'));
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            {lang === 'kk'
              ? 'Модуль 1. «Жол мен инфрақұрылым» — Өтінімдер және ИИ-дедупликация'
              : 'Модуль 1. «Жол мен инфрақұрылым» — Заявки жителей и AI-дедупликация'}
          </h2>
          <p className="text-xs qt-muted mt-0.5">
            {lang === 'kk'
              ? 'Фотомен немесе фотосыз (тек мекенжай + сипаттама) өтінім жіберу, ЖИ санаттауы және диспетчердің дубликаттарды біріктіруі.'
              : 'Подача дефекта с фото или без фото (адрес + текст KZ/RU), AI-классификация и объединение дубликатов диспетчером в одну задачу.'}
          </p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="px-3 py-1 rounded-full qt-card border font-semibold">
            {lang === 'kk' ? 'Барлық өтінім' : 'Заявок'}: {data.reports.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-700 font-semibold">
            {lang === 'kk' ? 'Дубликат топтары' : 'Кластеры дубликатов'}: {data.suggested_clusters.length}
          </span>
          <span className="px-3 py-1 rounded-full bg-teal-500/15 border border-teal-500/40 text-teal-700 font-semibold">
            {lang === 'kk' ? 'Инциденттер' : 'Инцидентов'}: {data.incidents.length}
          </span>
        </div>
      </div>

      {errMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-800 text-xs font-semibold">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Resident Submission Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
          <div className="font-bold text-sm flex items-center gap-2">
            <Camera className="w-4 h-4 text-teal-600" />
            {lang === 'kk' ? 'Тұрғын өтінімі (фотомен / фотосыз)' : 'Подача заявки жителя (с фото или без фото)'}
          </div>

          <div className="space-y-1">
            <label className="qt-soft font-medium">
              {lang === 'kk' ? 'Мекенжай' : 'Адрес дефекта'}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full qt-input border rounded-lg px-3 py-2"
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-2 items-end">
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">Lon</span>
              <input
                type="text"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                className="w-full qt-input border rounded-lg px-2 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">Lat</span>
              <input
                type="text"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full qt-input border rounded-lg px-2 py-1.5 tabular-nums"
              />
            </label>
            <button
              type="button"
              onClick={onPickOnMainMap}
              className="py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-700 font-semibold flex items-center justify-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              {lang === 'kk' ? 'Картадан' : 'С карты'}
            </button>
          </div>

          <div className="space-y-1">
            <label className="qt-soft font-medium">
              {lang === 'kk' ? 'Ақау сипаттамасы (қазақша немесе орысша)' : 'Описание дефекта (на казахском или русском)'}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                lang === 'kk'
                  ? 'Мысалы: Қорқыт Ата көшесінде шұңқыр бар, көліктерге кедергі...'
                  : 'Например: Глубокая яма на дороге возле поликлиники №1...'
              }
              className="w-full qt-input border rounded-lg p-2.5"
              required
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {[
                lang === 'kk' ? 'Қорқыт Ата көшесінде шұңқыр бар' : 'Большая яма на асфальте ул. Коркыт Ата',
                lang === 'kk' ? 'Көше шамы жанбай тұр' : 'Не горит уличный фонарь на переходе',
                lang === 'kk' ? 'Су құбыры жарылып, су ағып жатыр' : 'Утечка воды из колодца на дорогу',
              ].map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setDescription(ex)}
                  className="text-[10px] px-2 py-0.5 rounded qt-card-soft border hover:border-teal-500"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Photo Upload */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="qt-soft font-medium">
                {lang === 'kk' ? 'Фото (міндетті емес)' : 'Фотография дефекта (опционально)'}
              </span>
              {photoData && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoData(null);
                    setPhotoName(null);
                  }}
                  className="text-[11px] text-rose-600 hover:underline"
                >
                  {lang === 'kk' ? 'Фотосыз жіберу' : 'Убрать фото'}
                </button>
              )}
            </div>
            <label className="flex items-center gap-2.5 w-full cursor-pointer">
              <span className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold shrink-0 transition">
                <Camera className="w-3.5 h-3.5" />
                {lang === 'kk' ? 'Фото таңдау' : 'Выбрать фото'}
              </span>
              <span className="text-[11px] qt-muted truncate">
                {photoName || (lang === 'kk' ? 'Файл таңдалмады (фотосыз болады)' : 'Файл не выбран (можно без фото)')}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>
            {photoData && (
              <img src={photoData} alt="Preview" className="h-28 w-full object-cover rounded-lg border" />
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !description.trim()}
            className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold flex items-center justify-center gap-2 shadow"
          >
            <Send className="w-4 h-4" />
            {submitting
              ? '...'
              : lang === 'kk'
              ? 'Өтінімді жіберу (ЖИ-тексеру)'
              : 'Отправить заявку (AI-анализ)'}
          </button>

          {lastSubmitted && (
            <div className="qt-card-soft border border-teal-500/40 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-700 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {lang === 'kk' ? 'ЖИ жіктеу нәтижесі' : 'AI-классификация'}
                </span>
                <span className="font-bold tabular-nums">
                  {Math.round(lastSubmitted.report.ai_confidence * 100)}%
                </span>
              </div>
              <div className="font-semibold">
                {lang === 'kk'
                  ? (CATEGORY_INFO[lastSubmitted.report.ai_category] || CATEGORY_INFO.pothole).kk
                  : (CATEGORY_INFO[lastSubmitted.report.ai_category] || CATEGORY_INFO.pothole).ru}
              </div>
              <div className="qt-muted">
                {lang === 'kk' ? lastSubmitted.report.ai_reason_kk : lastSubmitted.report.ai_reason_ru}
              </div>
              {lastSubmitted.duplicate_candidates?.length > 0 && (
                <div className="pt-1 border-t text-amber-700 font-semibold">
                  {lang === 'kk'
                    ? `Маңайда ${lastSubmitted.duplicate_candidates.length} ұқсас өтінім табылды (сәйкестік ${Math.round((lastSubmitted.duplicate_candidates[0].similarity_score ?? 0.85) * 100)}%)!`
                    : `Найдено ${lastSubmitted.duplicate_candidates.length} похожих заявок рядом (сходство ${Math.round((lastSubmitted.duplicate_candidates[0].similarity_score ?? 0.85) * 100)}%)!`}
                </div>
              )}
            </div>
          )}
        </form>

        {/* RIGHT: Dispatcher Duplicate Clusters + Unified Incidents */}
        <div className="lg:col-span-7 space-y-4">
          {/* Grouped Duplicate Clusters */}
          <div className="qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-500" />
                {lang === 'kk'
                  ? 'Диспетчер: Дубликаттарды біріктіру тобы'
                  : 'Диспетчер: Сгруппированные дубликаты'}
              </h3>
              <input
                type="text"
                value={crewInput}
                onChange={(e) => setCrewInput(e.target.value)}
                className="qt-input border rounded-lg px-2.5 py-1 text-[11px] w-full sm:w-60"
                placeholder="Бригада"
              />
            </div>

            {!isDispatcher && (
              <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 text-[11px]">
                {lang === 'kk'
                  ? 'Өтінімдерді біріктіру және бригадаға жіберу үшін жоғарыдан «Диспетчер» рөлін таңдаңыз.'
                  : 'Для подтверждения объединения дубликатов переключите роль на «Диспетчер» в шапке.'}
              </div>
            )}

            {data.suggested_clusters.length === 0 ? (
              <div className="qt-muted italic py-2">
                {lang === 'kk' ? 'Барлық дубликаттар біріктірілген.' : 'Все выявленные дубликаты уже объединены в инциденты.'}
              </div>
            ) : (
              <div className="space-y-3">
                {data.suggested_clusters.map((cl: any) => {
                  const cat = CATEGORY_INFO[cl.ai_category] || CATEGORY_INFO.pothole;
                  return (
                    <div key={cl.group_key} className="qt-card-soft border border-amber-500/40 rounded-xl p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${cat.badge}`}>
                            {lang === 'kk' ? cat.kk : cat.ru}
                          </span>
                          <span className="font-bold">
                            {cl.count} {lang === 'kk' ? 'өтінім' : 'жалобы(ы)'} ·{' '}
                            {lang === 'kk' ? cl.address_kk : cl.address_ru}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onFlyTo(cl.lon, cl.lat, 16.2)}
                            className="px-2 py-1 rounded-lg qt-card border text-sky-700 font-semibold flex items-center gap-1"
                          >
                            <Navigation className="w-3 h-3" />
                            {lang === 'kk' ? 'Карта' : 'На карте'}
                          </button>
                          <button
                            disabled={!isDispatcher}
                            onClick={() => handleMergeCluster(cl.report_ids)}
                            className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {lang === 'kk' ? '1 инцидентке біріктіру' : 'Объединить в 1 инцидент'}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {(cl.reports || []).map((rep: any) => (
                          <div key={rep.id} className="flex items-center justify-between qt-card border rounded-lg px-2.5 py-1.5">
                            <div>
                              <span className="font-semibold">{rep.reporter_name}:</span>{' '}
                              <span className="qt-soft">{rep.description}</span>
                            </div>
                            <span className="text-[10px] qt-muted shrink-0 ml-2">
                              {rep.has_photo ? '📷 фото' : '📝 текст'} · {Math.round((rep.ai_confidence ?? 0.85) * 100)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Unified Incidents (Single Crew Task -> Common Status for all Residents) */}
          <div className="qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Wrench className="w-4 h-4 text-teal-600" />
              {lang === 'kk'
                ? 'Бірыңғай инциденттер (тұрғындарға ортақ мәртебе)'
                : 'Единые инциденты (общий статус для всех жителей)'}
            </h3>

            {data.incidents.length === 0 ? (
              <div className="qt-muted">
                {lang === 'kk'
                  ? 'Әзірге біріктірілген инциденттер жоқ — жоғарыдағы дубликаттарды біріктіріңіз.'
                  : 'Пока нет подтверждённых инцидентов — объедините кластер дубликатов выше.'}
              </div>
            ) : (
              <div className="space-y-2">
                {data.incidents.map((inc: any) => {
                  const st = STATUS_LABELS[inc.status] || STATUS_LABELS.assigned;
                  return (
                    <div key={inc.id} className="qt-card-soft border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">
                          {lang === 'kk' ? inc.title_kk : inc.title_ru}
                        </div>
                        <div className="text-[11px] qt-muted mt-0.5">
                          {inc.assigned_crew} ·{' '}
                          <b>
                            {inc.report_count ?? inc.reports_count ?? 1}{' '}
                            {lang === 'kk' ? 'тұрғын ортақ мәртебені көреді' : 'жителей видят единый статус'}
                          </b>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${st.cls}`}>
                          {lang === 'kk' ? st.kk : st.ru}
                        </span>
                        {isDispatcher && (
                          <select
                            value={inc.status}
                            onChange={(e) => handleStatusChange(inc.id, e.target.value)}
                            className="qt-input border rounded-lg px-2 py-1 text-[11px]"
                          >
                            <option value="assigned">{STATUS_LABELS.assigned[lang]}</option>
                            <option value="in_progress">{STATUS_LABELS.in_progress[lang]}</option>
                            <option value="resolved">{STATUS_LABELS.resolved[lang]}</option>
                          </select>
                        )}
                        {onEscalateToJolImpact && (
                          <button
                            type="button"
                            onClick={() =>
                              onEscalateToJolImpact({
                                address: lang === 'kk' ? (inc.address_kk || inc.title_kk) : (inc.address_ru || inc.title_ru),
                                lon: Number(inc.lon) || 65.4895,
                                lat: Number(inc.lat) || 44.8565,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-700 hover:bg-rose-500/25 font-semibold text-[11px] flex items-center gap-1"
                            title={lang === 'kk' ? 'Осы көшені JolImpact арқылы жөндеуге жабу' : 'Смоделировать перекрытие улицы в JolImpact'}
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>{lang === 'kk' ? 'Жолды жабу' : 'Перекрытие'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== MODULE 2: «AUYLBUS AI» ====================
export const AuylBusModuleView: React.FC<{
  lang: Lang;
  role: Role;
  onDataChanged: () => void;
}> = ({ lang, role, onDataChanged }) => {
  const [data, setData] = useState<any | null>(null);
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [selectedDay, setSelectedDay] = useState('tuesday');
  const [selectedRouteId, setSelectedRouteId] = useState('ab_route_makhambet');
  const [reqRouteId, setReqRouteId] = useState('ab_route_makhambet');

  const AUYL_DISTRICTS = [
    { id: 'all', ru: 'Все районы (Арал — Жанакорган)', kk: 'Барлық аудандар (Арал — Жаңақорған)' },
    { id: 'dist_aral', ru: 'Аральский район', kk: 'Арал ауданы' },
    { id: 'dist_kazaly', ru: 'Казалинский район', kk: 'Қазалы ауданы' },
    { id: 'dist_karmakshy', ru: 'Кармакшинский район', kk: 'Қармақшы ауданы' },
    { id: 'dist_zhalagash', ru: 'Жалагашский район', kk: 'Жалағаш ауданы' },
    { id: 'dist_syrdariya', ru: 'Сырдарьинский район', kk: 'Сырдария ауданы' },
    { id: 'city_kyzylorda', ru: 'Пригород г. Кызылорда', kk: 'Қызылорда маңы ауылдары' },
    { id: 'dist_shieli', ru: 'Шиелийский район', kk: 'Шиелі ауданы' },
    { id: 'dist_zhanakorgan', ru: 'Жанакорганский район', kk: 'Жаңақорған ауданы' },
    { id: 'region_kyzylorda', ru: 'Магистраль Арал — Жанакорган', kk: 'Арал — Жаңақорған экспресс' },
  ];

  const filteredRoutes = (data?.routes || []).filter(
    (r: any) => districtFilter === 'all' || r.district_id === districtFilter
  );
  const [reqDay, setReqDay] = useState('tuesday');
  const [reqArrival, setReqArrival] = useState('09:00');
  const [reqPax, setReqPax] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const isCarrier = role === 'carrier' || role === 'admin' || role === 'analyst';

  const load = async (day = selectedDay) => {
    try {
      const res = await api.getAuylBusAnalytics(day);
      setData(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load(selectedDay);
  }, [selectedDay]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMsg(null);
    try {
      const res = await api.createPassengerRequest({
        route_id: reqRouteId,
        day_of_week: reqDay,
        target_arrival_time: reqArrival,
        passengers_count: reqPax,
      });
      setMsg(
        lang === 'kk'
          ? `Өтінім қабылданды! Ұсынылған рейс: ${res.assigned_departure || '—'}`
          : `Заявка принята! Подобранный рейс отправления: ${res.assigned_departure || '—'}`
      );
      await load(selectedDay);
      onDataChanged();
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveOption = async (routeId: string, departures: string[]) => {
    await api.approveAuylBusSchedule(routeId, departures);
    setMsg(
      lang === 'kk'
        ? 'Жаңа кесте бекітілді — тұрғындардың карточкалары жаңартылды!'
        : 'Новое расписание утверждено перевозчиком — время рейса обновлено для всех жителей!'
    );
    await load(selectedDay);
    onDataChanged();
  };

  const activeRouteOpt = (data?.route_options || []).find((o: any) => o.route_id === selectedRouteId) || data?.route_options?.[0];
  const maxDayVal = Math.max(1, ...(data?.analytics?.by_day || []).map((d: any) => d.ai_forecast_pax));

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Truck className="w-5 h-5 text-teal-600" />
            {lang === 'kk'
              ? 'Модуль 2. «AuylBus AI» — Ауыл мен орталық арасындағы рейстерді бейімдеу'
              : 'Модуль 2. «AuylBus AI» — Адаптация рейсов село ↔ райцентр под спрос'}
          </h2>
          <p className="text-xs qt-muted mt-0.5">
            {lang === 'kk'
              ? 'Тұрғындардың келу уақытына сұранысы, ЖИ жолаушылар болжамы және тасымалдаушының кестені бекітуі.'
              : 'Заявки жителей с целевым временем прибытия, AI-прогноз пассажиропотока и подбор расписания под вместимость и парк автобусов.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={districtFilter}
            onChange={(e) => {
              const dist = e.target.value;
              setDistrictFilter(dist);
              const first = (data?.routes || []).find(
                (r: any) => dist === 'all' || r.district_id === dist
              );
              if (first) {
                setReqRouteId(first.id);
                setSelectedRouteId(first.id);
              }
            }}
            className="qt-input border rounded-xl px-3 py-2 text-xs font-semibold"
          >
            {AUYL_DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'kk' ? d.kk : d.ru}
              </option>
            ))}
          </select>

          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
            className="qt-input border rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <option value="monday">{lang === 'kk' ? 'Дүйсенбі' : 'Понедельник'}</option>
            <option value="tuesday">{lang === 'kk' ? 'Сейсенбі (пик)' : 'Вторник (пик)'}</option>
            <option value="wednesday">{lang === 'kk' ? 'Сәрсенбі' : 'Среда'}</option>
            <option value="thursday">{lang === 'kk' ? 'Бейсенбі' : 'Четверг'}</option>
            <option value="friday">{lang === 'kk' ? 'Жұма' : 'Пятница'}</option>
            <option value="saturday">{lang === 'kk' ? 'Сенбі' : 'Суббота'}</option>
          </select>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Top Row: Resident Trip Demand + AI Demand by Day/Hour */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Resident Demand Form */}
        <form onSubmit={handleSubmitRequest} className="lg:col-span-4 qt-card border rounded-2xl p-4 space-y-3 text-xs shadow-sm">
          <div className="font-bold text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-600" />
            {lang === 'kk' ? 'Тұрғын өтінімі: қашан жету керек?' : 'Заявка жителя: к какому времени нужно быть?'}
          </div>

          <label className="block space-y-1">
            <span className="qt-soft font-medium">
              {lang === 'kk' ? 'Бағыт (Ауыл → Орталық)' : 'Направление (Село → Райцентр)'}
            </span>
            <select
              value={reqRouteId}
              onChange={(e) => {
                setReqRouteId(e.target.value);
                setSelectedRouteId(e.target.value);
              }}
              className="w-full qt-input border rounded-lg px-2.5 py-2"
            >
              {(filteredRoutes).map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.route_code}: {lang === 'kk' ? r.origin_village_kk : r.origin_village_ru} →{' '}
                  {lang === 'kk' ? r.dest_center_kk : r.dest_center_ru}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Күн' : 'День'}</span>
              <select
                value={reqDay}
                onChange={(e) => setReqDay(e.target.value)}
                className="w-full qt-input border rounded-lg px-2 py-1.5"
              >
                <option value="monday">{lang === 'kk' ? 'Дс' : 'Пн'}</option>
                <option value="tuesday">{lang === 'kk' ? 'Сс' : 'Вт'}</option>
                <option value="wednesday">{lang === 'kk' ? 'Ср' : 'Ср'}</option>
                <option value="thursday">{lang === 'kk' ? 'Бс' : 'Чт'}</option>
                <option value="friday">{lang === 'kk' ? 'Жм' : 'Пт'}</option>
                <option value="saturday">{lang === 'kk' ? 'Сб' : 'Сб'}</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Келу уақыты' : 'Прибыть к'}</span>
              <input
                type="time"
                value={reqArrival}
                onChange={(e) => setReqArrival(e.target.value)}
                className="w-full qt-input border rounded-lg px-2 py-1.5 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">{lang === 'kk' ? 'Адам саны' : 'Мест'}</span>
              <input
                type="number"
                min={1}
                max={30}
                value={reqPax}
                onChange={(e) => setReqPax(Number(e.target.value))}
                className="w-full qt-input border rounded-lg px-2 py-1.5 tabular-nums"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold shadow"
          >
            {lang === 'kk' ? 'Сұранысты тіркеу' : 'Отправить заявку на поездку'}
          </button>

          {/* Resident Active Trip Cards */}
          <div className="pt-2 border-t space-y-1.5 max-h-44 overflow-y-auto">
            <div className="font-semibold qt-soft">
              {lang === 'kk' ? 'Тұрғын рейс карточкалары' : 'Активные поездки жителей'}
            </div>
            {(data?.requests || []).slice(0, 6).map((rq: any) => {
              const dayLbl = TRIP_DAY_LABELS[rq.day_of_week]?.[lang] || rq.day_of_week;
              const stLbl = TRIP_STATUS_LABELS[rq.status]?.[lang] || rq.status;
              return (
                <div key={rq.id} className="qt-card-soft border rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold">
                      {lang === 'kk' ? rq.origin_village_kk : rq.origin_village_ru} → {rq.target_arrival_time}
                    </div>
                    <div className="text-[10px] qt-muted">
                      {dayLbl} · {rq.passengers_count} {lang === 'kk' ? 'жолаушы' : 'пасс.'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-teal-700 tabular-nums">
                      {rq.assigned_departure ? `🚌 ${rq.assigned_departure}` : '⏳'}
                    </div>
                    <div className="text-[10px] qt-muted">{stLbl}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </form>

        {/* Carrier Demand Heatmap & AI Forecast */}
        <div className="lg:col-span-8 qt-card border rounded-2xl p-4 space-y-4 text-xs shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-600" />
              {lang === 'kk'
                ? 'Сұраныс панелі және ЖИ жолаушылар болжамы'
                : 'Сводная панель спроса и AI-прогноз пассажиропотока'}
            </h3>
            <span className="text-[11px] qt-muted">
              {lang === 'kk' ? data?.analytics?.model_note_kk : data?.analytics?.model_note_ru}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* By Day of Week */}
            <div className="qt-card-soft border rounded-xl p-3 space-y-2">
              <div className="font-semibold">
                {lang === 'kk' ? 'Апта күндері бойынша болжам' : 'Спрос и прогноз по дням недели'}
              </div>
              <div className="space-y-1.5">
                {(data?.analytics?.by_day || []).map((d: any) => (
                  <div key={d.day} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] tabular-nums">
                      <span className="font-semibold">{lang === 'kk' ? d.label_kk : d.label_ru}</span>
                      <span>
                        {lang === 'kk' ? 'Өтінім' : 'Заявок'}: <b>{d.real_requests_pax}</b> · AI:{' '}
                        <b className="text-teal-700">{d.ai_forecast_pax} пасс.</b>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-teal-500"
                        style={{ width: `${Math.min(100, (d.ai_forecast_pax / maxDayVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* By Hour Slot */}
            <div className="qt-card-soft border rounded-xl p-3 space-y-2">
              <div className="font-semibold">
                {lang === 'kk' ? 'Уақыт слоттары бойынша жүктеме' : 'Нагрузка по временным слотам'}
              </div>
              <div className="space-y-1.5">
                {(data?.analytics?.by_hour || []).map((h: any) => (
                  <div key={h.slot} className="flex items-center justify-between qt-card border rounded-lg px-2.5 py-1.5 tabular-nums">
                    <span className="font-bold">{h.slot}</span>
                    <span className="qt-muted">
                      {lang === 'kk' ? 'Сұраныс' : 'Заявки'}: <b>{h.real_requests_pax}</b>
                    </span>
                    <span className="text-teal-700 font-bold">AI: {h.ai_forecast_pax}</span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 font-semibold">
                      {h.recommended_buses} 🚌
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Schedule Comparison & Proposals */}
          {activeRouteOpt && (
            <div className="pt-2 border-t space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm">
                  {lang === 'kk' ? 'Кестені оңтайландыру нұсқалары' : 'Варианты нового расписания'}:{' '}
                  <span className="text-teal-700">{activeRouteOpt.route_code}</span>
                </div>
                <select
                  value={selectedRouteId}
                  onChange={(e) => setSelectedRouteId(e.target.value)}
                  className="qt-input border rounded-lg px-2.5 py-1.5"
                >
                  {(filteredRoutes).map((r: any) => (
                    <option key={r.id} value={r.id}>
                      {r.route_code} — {lang === 'kk' ? r.origin_village_kk : r.origin_village_ru}
                    </option>
                  ))}
                </select>
              </div>

              {!isCarrier && (
                <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 text-[11px]">
                  {lang === 'kk'
                    ? 'Кестені бекіту үшін жоғарыдан «Тасымалдаушы» рөліне ауысыңыз.'
                    : 'Для утверждения нового расписания переключитесь на роль «Перевозчик».'}
                </div>
              )}

              <div className="qt-card-soft border rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <b>{lang === 'kk' ? 'Ағымдағы кесте' : 'Действующее'}:</b>{' '}
                  <span className="font-mono">{activeRouteOpt.current_departures.join(' · ')}</span>
                </span>
                <span className="tabular-nums">
                  {lang === 'kk' ? 'Уақытында' : 'Вовремя'}:{' '}
                  <b className="text-amber-700">{activeRouteOpt.current_metrics.on_time_pct}%</b> ·{' '}
                  {lang === 'kk' ? 'Пик жүктеме' : 'Загрузка'}:{' '}
                  <b>{activeRouteOpt.current_metrics.peak_load_pct}%</b>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeRouteOpt.options.map((opt: any) => (
                  <div key={opt.id} className="qt-card-soft border border-teal-500/40 rounded-xl p-3 flex flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      <div className="font-bold text-teal-700">{lang === 'kk' ? opt.title_kk : opt.title_ru}</div>
                      <p className="text-[11px] qt-muted">{lang === 'kk' ? opt.desc_kk : opt.desc_ru}</p>
                      <div className="font-mono text-[11px] font-semibold qt-card border rounded p-1.5">
                        {opt.departures.join(' · ')}
                      </div>
                      <div className="flex justify-between text-[11px] tabular-nums">
                        <span>
                          {lang === 'kk' ? 'Уақытында' : 'Вовремя'}:{' '}
                          <b className="text-emerald-700">{opt.on_time_pct}%</b>
                        </span>
                        <span>
                          {lang === 'kk' ? 'Жүктеме' : 'Пик'}: <b>{opt.peak_load_pct}%</b>
                        </span>
                        <span>{opt.buses_needed} 🚌</span>
                      </div>
                    </div>
                    <button
                      disabled={!isCarrier}
                      onClick={() => handleApproveOption(activeRouteOpt.route_id, opt.departures)}
                      className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold"
                    >
                      {lang === 'kk' ? 'Кестені бекіту' : 'Утвердить расписание'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== MODULE 3: «JOLIMPACT» ====================
export const JolImpactModuleView: React.FC<{
  lang: Lang;
  role: Role;
  preselectedRoadHint?: { address: string; lon: number; lat: number; ts: number } | null;
  onFlyTo: (lon: number, lat: number, zoom?: number) => void;
  onDataChanged: () => void;
}> = ({ lang, role, preselectedRoadHint, onFlyTo, onDataChanged }) => {
  const [data, setData] = useState<any | null>(null);
  const [segId, setSegId] = useState('cst_zhibek_zholy');
  const [reason, setReason] = useState(
    lang === 'kk' ? 'Жол жамылғысын күрделі жөндеу' : 'Капитальный ремонт дорожного покрытия'
  );
  useEffect(() => {
    setReason((prev) => {
      if (
        prev === 'Капитальный ремонт дорожного покрытия' ||
        prev === 'Жол жамылғысын күрделі жөндеу'
      ) {
        return lang === 'kk'
          ? 'Жол жамылғысын күрделі жөндеу'
          : 'Капитальный ремонт дорожного покрытия';
      }
      return prev;
    });
  }, [lang]);
  const [extraMin, setExtraMin] = useState(14);
  const [startTime, setStartTime] = useState('2026-12-05T08:00');
  const [endTime, setEndTime] = useState('2026-12-05T19:00');
  const [msg, setMsg] = useState<string | null>(null);

  const isDispatcher = role === 'dispatcher' || role === 'admin' || role === 'analyst';
  const isCarrier = role === 'carrier' || role === 'admin' || role === 'analyst';

  const ROAD_SEGMENTS = [
    { id: 'cst_korkyt_full', ru: 'ул. Коркыт Ата', kk: 'Қорқыт Ата к-сі', lon: 65.4895, lat: 44.8565 },
    { id: 'cst_tasboget', ru: 'шоссе Кызылорда — Тасбөгет', kk: 'Қызылорда — Тасбөгет тас жолы', lon: 65.5180, lat: 44.8300 },
    { id: 'cst_zhibek_zholy', ru: 'ул. Жибек Жолы', kk: 'Жібек Жолы к-сі', lon: 65.4750, lat: 44.8590 },
    { id: 'cst_bridge', ru: 'Мост через Сырдарью', kk: 'Сырдария көпірі', lon: 65.4730, lat: 44.8400 },
    { id: 'cst_nazarbayev_full', ru: 'пр. Н. Назарбаева', kk: 'Н. Назарбаев д-лы', lon: 65.4890, lat: 44.8485 },
  ];

  useEffect(() => {
    if (!preselectedRoadHint) return;
    const addrLower = preselectedRoadHint.address.toLowerCase();
    let best = ROAD_SEGMENTS[0];
    let bestDist = Infinity;
    for (const seg of ROAD_SEGMENTS) {
      if (addrLower.includes('тасб') || addrLower.includes('tasb')) {
        if (seg.id === 'cst_tasboget') { best = seg; break; }
      } else if (addrLower.includes('назарб')) {
        if (seg.id === 'cst_nazarbayev_full') { best = seg; break; }
      } else if (addrLower.includes('жібек') || addrLower.includes('жибек')) {
        if (seg.id === 'cst_zhibek_zholy') { best = seg; break; }
      } else if (addrLower.includes('көпір') || addrLower.includes('мост')) {
        if (seg.id === 'cst_bridge') { best = seg; break; }
      }
      const d = Math.hypot(seg.lon - preselectedRoadHint.lon, seg.lat - preselectedRoadHint.lat);
      if (d < bestDist) {
        bestDist = d;
        best = seg;
      }
    }
    setSegId(best.id);
    setReason(
      lang === 'kk'
        ? `Модуль 1 өтінімі бойынша жөндеу (${preselectedRoadHint.address})`
        : `Ремонт по инциденту Модуля 1 (${preselectedRoadHint.address})`
    );
    setMsg(
      lang === 'kk'
        ? `Модуль 1 инцидентінен көше таңдалды: ${best.kk}. Енді «Жабуды есептеу» батырмасын басыңыз.`
        : `Выбрана улица из Модуля 1: ${best.ru}. Нажмите кнопку ниже, чтобы рассчитать 5-шаговое перекрытие.`
    );
  }, [preselectedRoadHint]);

  const load = async () => {
    try {
      const res = await api.getJolImpact();
      setData(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    const seg = ROAD_SEGMENTS.find((s) => s.id === segId) || ROAD_SEGMENTS[0];
    await api.createRoadClosure({
      road_segment_id: seg.id,
      road_name_ru: seg.ru,
      road_name_kk: seg.kk,
      reason_ru: reason,
      reason_kk: reason,
      lon: seg.lon,
      lat: seg.lat,
      start_time: startTime,
      end_time: endTime,
      detour_available: true,
      detour_extra_min: extraMin,
    });
    setMsg(lang === 'kk' ? 'Жол жабылуы қосылды, 5 қадамдық әсер есептелді!' : 'Перекрытие добавлено, 5-шаговый расчёт последствий выполнен!');
    await load();
    onDataChanged();
  };

  const handleConfirmMitigation = async (closureId: string, code: 'early_departure' | 'temp_stop') => {
    await api.confirmClosureMitigation(closureId, code);
    setMsg(
      lang === 'kk'
        ? 'Тасымалдаушы шешімді растады — карта мен тұрғын рейстері жаңартылды!'
        : 'Перевозчик подтвердил сценарий — карта и карточки рейсов для жителей обновлены!'
    );
    await load();
    onDataChanged();
  };

  const handleResolve = async (closureId: string) => {
    await api.resolveRoadClosure(closureId);
    await load();
    onDataChanged();
  };

  const prio = data?.priority_comparison;

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-500" />
          {lang === 'kk'
            ? 'Модуль 3. «JolImpact» — Жол жабылуының 5 қадамдық әсері және ӘМО қолжетімділігі'
            : 'Модуль 3. «JolImpact» — Оценка последствий перекрытий (связь Модулей 1 и 2) и СЗО'}
        </h2>
        <p className="text-xs qt-muted mt-0.5">
          {lang === 'kk'
            ? 'Жабық учаске → зардап шеккен AuylBus рейстері → айналма жол → кешігетін жолаушылар → сценарийлер және жөндеу басымдығы.'
            : 'Перекрытие участка → поиск рейсов AuylBus → пересчёт объезда → подсчёт опоздавших → сравнение сценариев и приоритетов ремонта.'}
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* Top Grid: Dispatcher Closure Form + Repair Priority Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        <form onSubmit={handleCreateClosure} className="lg:col-span-4 qt-card border rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="font-bold text-sm">
            {lang === 'kk' ? 'Диспетчер: Жолды жабу / жөндеу' : 'Диспетчер: Назначить перекрытие дороги'}
          </div>
          {!isDispatcher && (
            <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-800 text-[11px]">
              {lang === 'kk'
                ? 'Жол жабуды енгізу үшін «Диспетчер» рөліне ауысыңыз.'
                : 'Переключите роль на «Диспетчер» для добавления перекрытия.'}
            </div>
          )}
          <select
            value={segId}
            onChange={(e) => setSegId(e.target.value)}
            className="w-full qt-input border rounded-lg px-2.5 py-2"
          >
            {ROAD_SEGMENTS.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'kk' ? s.kk : s.ru}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full qt-input border rounded-lg px-2.5 py-2"
            placeholder={lang === 'kk' ? 'Себебі' : 'Причина перекрытия'}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="qt-input border rounded-lg px-2 py-1.5 text-[11px]"
            />
            <input
              type="text"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="qt-input border rounded-lg px-2 py-1.5 text-[11px]"
            />
          </div>
          <label className="flex items-center justify-between">
            <span className="qt-soft">{lang === 'kk' ? 'Айналма жол қосымша уақыты' : 'Задержка объезда (мин)'}</span>
            <input
              type="number"
              min={5}
              max={60}
              value={extraMin}
              onChange={(e) => setExtraMin(Number(e.target.value))}
              className="w-20 qt-input border rounded-lg px-2 py-1 tabular-nums"
            />
          </label>
          <button
            type="submit"
            disabled={!isDispatcher}
            className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold"
          >
            {lang === 'kk' ? 'Жабуды қосу және есептеу' : 'Задать перекрытие и рассчитать'}
          </button>
        </form>

        {/* Repair Priority Comparison (2+ closures) */}
        <div className="lg:col-span-8 qt-card border rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="font-bold text-sm flex items-center gap-2">
            <Route className="w-4 h-4 text-teal-600" />
            {lang === 'kk'
              ? 'Жөндеу басымдықтарын салыстыру (қай учаскені бірінші ашу керек?)'
              : 'Сравнение приоритетов ремонта (какой участок открыть первым?)'}
          </div>
          {prio && (
            <>
              <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-500/40 text-teal-900 font-semibold">
                ★ {lang === 'kk' ? prio.recommendation_kk : prio.recommendation_ru}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="qt-muted border-b">
                    <tr>
                      <th className="py-2">#</th>
                      <th className="py-2">{lang === 'kk' ? 'Жол учаскесі' : 'Перекрытый участок'}</th>
                      <th className="py-2">{lang === 'kk' ? 'Қалпына келетін рейстер' : 'Восст. маршрутов'}</th>
                      <th className="py-2">{lang === 'kk' ? 'Кешігуден құтқар. пасс.' : 'Спасённых поездок'}</th>
                      <th className="py-2">{lang === 'kk' ? 'ӘМО (мектеп/емх./ХҚКО)' : 'СЗО в зоне'}</th>
                      <th className="py-2">{lang === 'kk' ? 'Рейтинг' : 'Индекс'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {prio.ranked_closures.map((rc: any, idx: number) => (
                      <tr key={rc.closure_id} className={idx === 0 ? 'bg-teal-500/5 font-semibold' : ''}>
                        <td className="py-2 font-bold text-teal-700">{idx + 1}</td>
                        <td className="py-2">{lang === 'kk' ? rc.road_name_kk : rc.road_name_ru}</td>
                        <td className="py-2">{rc.routes_restored}</td>
                        <td className="py-2 text-rose-600 font-bold">{rc.passengers_restored} пасс.</td>
                        <td className="py-2">{rc.szo_restored}</td>
                        <td className="py-2 font-bold">{rc.priority_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Detailed 5-Step Impacts for each Active Closure */}
      <div className="space-y-4">
        {(data?.impacts || []).map((imp: any) => {
          const cl = (data?.closures || []).find((c: any) => c.id === imp.closure_id);
          if (!cl || cl.status !== 'active') return null;
          return (
            <div key={imp.closure_id} className="qt-card border border-rose-500/30 rounded-2xl p-4 space-y-4 text-xs shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                <div>
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 font-bold text-[10px]">
                    {lang === 'kk' ? 'БЕЛСЕНДІ ЖАБЫЛУ' : 'АКТИВНОЕ ПЕРЕКРЫТИЕ'}
                  </span>
                  <h3 className="text-base font-bold mt-1">
                    {lang === 'kk' ? imp.road_name_kk : imp.road_name_ru}
                  </h3>
                  <div className="qt-muted">
                    {lang === 'kk' ? cl.reason_kk : cl.reason_ru} · {cl.start_time.replace('T', ' ')} →{' '}
                    {cl.end_time.replace('T', ' ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onFlyTo(cl.lon, cl.lat, 15.6)}
                    className="px-3 py-1.5 rounded-lg qt-card-soft border font-semibold flex items-center gap-1"
                  >
                    <Navigation className="w-3.5 h-3.5 text-sky-600" />
                    {lang === 'kk' ? 'Картада' : 'На 3D-карте'}
                  </button>
                  {isDispatcher && (
                    <button
                      onClick={() => handleResolve(cl.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    >
                      {lang === 'kk' ? 'Жолды ашу' : 'Открыть движение'}
                    </button>
                  )}
                </div>
              </div>

              {/* Steps 1, 2, 3 KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
                <div className="qt-card-soft border rounded-xl p-3">
                  <div className="qt-muted text-[10px]">1. {lang === 'kk' ? 'Рейстер' : 'Затронуто рейсов'}</div>
                  <div className="text-lg font-bold text-rose-600">{imp.affected_routes_count}</div>
                  <div className="text-[10px] qt-muted">
                    {imp.affected_routes.map((r: any) => r.route_code).join(', ')}
                  </div>
                </div>
                <div className="qt-card-soft border rounded-xl p-3">
                  <div className="qt-muted text-[10px]">2. {lang === 'kk' ? 'Айналма жол' : 'Пересчёт объезда'}</div>
                  <div className="text-lg font-bold text-amber-600">+{imp.detour_extra_min} мин</div>
                  <div className="text-[10px] qt-muted">
                    {imp.affected_routes[0] ? `${imp.affected_routes[0].base_duration_min} → ${imp.affected_routes[0].new_duration_min} мин` : ''}
                  </div>
                </div>
                <div className="qt-card-soft border rounded-xl p-3">
                  <div className="qt-muted text-[10px]">3. {lang === 'kk' ? 'Кешігетін жолаушылар' : 'Не успеют к цели'}</div>
                  <div className="text-lg font-bold text-rose-600">{imp.delayed_passengers_count} пасс.</div>
                  <div className="text-[10px] qt-muted">
                    {imp.delayed_requests_count} {lang === 'kk' ? 'өтінім' : 'заявок'}
                  </div>
                </div>
                <div className="qt-card-soft border rounded-xl p-3">
                  <div className="qt-muted text-[10px]">{lang === 'kk' ? 'ӘМО әсер аймағы' : 'Затронутые СЗО'}</div>
                  <div className="text-lg font-bold text-sky-600">{imp.impacted_szo_count}</div>
                  <div className="text-[10px] qt-muted">
                    {lang === 'kk' ? 'Балама маршруттар' : 'Альтерн. маршрутов'}: {imp.alternative_routes_available.length}
                  </div>
                </div>
              </div>

              {/* Step 4 & 5: Mitigation Scenarios + Carrier Confirmation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {imp.mitigation_scenarios.map((sc: any) => {
                  const chosen = imp.carrier_confirmed && imp.selected_mitigation === sc.code;
                  return (
                    <div
                      key={sc.code}
                      className={`qt-card-soft border rounded-xl p-3 flex flex-col justify-between gap-2 ${
                        chosen ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-teal-500/40'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="font-bold flex items-center justify-between">
                          <span>{lang === 'kk' ? sc.title_kk : sc.title_ru}</span>
                          {chosen && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 text-[10px]">
                              ✓ {lang === 'kk' ? 'Бекітілген' : 'Подтверждено'}
                            </span>
                          )}
                        </div>
                        <p className="qt-muted">{lang === 'kk' ? sc.desc_kk : sc.desc_ru}</p>
                        <div className="flex gap-4 font-semibold tabular-nums pt-1">
                          <span className="text-emerald-700">
                            {lang === 'kk' ? 'Уақытында жетеді' : 'Успеют вовремя'}: {sc.passengers_on_time} пасс.
                          </span>
                          <span>
                            {lang === 'kk' ? 'Жаяу' : 'Пешком'}: {sc.extra_walk_m} м
                          </span>
                        </div>
                      </div>
                      <button
                        disabled={!isCarrier}
                        onClick={() => handleConfirmMitigation(imp.closure_id, sc.code)}
                        className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-bold"
                      >
                        {lang === 'kk' ? 'Тасымалдаушы: Сценарийді растау' : 'Перевозчик: Подтвердить сценарий'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* СЗО Accessibility List */}
              {imp.impacted_szo.length > 0 && (
                <div className="qt-card-soft border rounded-xl p-3 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    {lang === 'kk'
                      ? 'Әлеуметтік маңызы бар нысандарға (ӘМО) қолжетімділік'
                      : 'Доступность социально значимых объектов (СЗО: школы, поликлиники, ЦОНы)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {imp.impacted_szo.map((f: any) => (
                      <div key={f.id} className="qt-card border rounded-lg p-2 flex items-start gap-2">
                        {f.facility_type === 'clinic' ? (
                          <Hospital className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                        ) : f.facility_type === 'tson' ? (
                          <Building2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        ) : (
                          <GraduationCap className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-semibold">{lang === 'kk' ? f.name_kk : f.name_ru}</div>
                          <div className="text-[10px] text-amber-700 font-medium">
                            +{f.extra_travel_min} мин ·{' '}
                            {(lang === 'kk' ? f.delayed_villages_kk : f.delayed_villages_ru).join(', ')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
