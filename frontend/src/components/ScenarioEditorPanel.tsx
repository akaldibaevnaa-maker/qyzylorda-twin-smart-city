import React, { useState } from 'react';
import {
  Plus,
  Undo2,
  Copy,
  RotateCcw,
  Save,
  Crosshair,
  AlertTriangle,
  CheckCircle2,
  Play,
  Trash2,
} from 'lucide-react';
import { Lang, Role, Scenario, ScenarioChange } from '../types';
import { TRANSLATIONS } from '../i18n/translations';

interface Props {
  lang: Lang;
  role: Role;
  scenarios: Scenario[];
  activeScenario: Scenario | null;
  pickedCoord: { lon: number; lat: number } | null;
  pickCoordinateMode: boolean;
  onTogglePickCoord: (val: boolean) => void;
  onSelectScenario: (id: string) => void;
  onCreateScenario: (nameRu: string, nameKk: string, changes: ScenarioChange[]) => Promise<void>;
  onUpdateScenario: (
    id: string,
    changes: ScenarioChange[],
    parameters: Record<string, any>,
    noteRu: string
  ) => Promise<void>;
  onDuplicateScenario: (id: string) => Promise<void>;
  onRevertVersion: (scenarioId: string, versionId: string) => Promise<void>;
  onDeleteScenario: (id: string) => Promise<void>;
  onClearPickedCoord: () => void;
}

export const ScenarioEditorPanel: React.FC<Props> = ({
  lang,
  role,
  scenarios,
  activeScenario,
  pickedCoord,
  pickCoordinateMode,
  onTogglePickCoord,
  onSelectScenario,
  onCreateScenario,
  onUpdateScenario,
  onDuplicateScenario,
  onRevertVersion,
  onDeleteScenario,
  onClearPickedCoord,
}) => {
  const t = TRANSLATIONS[lang];
  const canEdit = role === 'analyst' || role === 'admin';

  const [changeType, setChangeType] = useState<ScenarioChange['type']>('add_crossing');
  const [nameRu, setNameRu] = useState(
    lang === 'kk' ? 'Жаңа жаяу өткел' : 'Новый пешеходный переход'
  );
  const [capacity, setCapacity] = useState(550);
  const [addedCapacity, setAddedCapacity] = useState(200);
  const [targetSchoolId, setTargetSchoolId] = useState('sch_2');
  const [targetStopId, setTargetStopId] = useState('stop_4');
  const [targetRouteId, setTargetRouteId] = useState('route_7');
  const [headwayMin, setHeadwayMin] = useState(7);
  const [operatingHours, setOperatingHours] = useState('06:30–23:00');
  const [costMln, setCostMln] = useState(42);
  const [lonInput, setLonInput] = useState('65.4885');
  const [latInput, setLatInput] = useState('44.8485');
  const [newScenName, setNewScenName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    const defaults: Record<string, { ru: string; kk: string }> = {
      add_crossing: { ru: 'Новый пешеходный переход', kk: 'Жаңа жаяу өткел' },
      add_school: { ru: 'Новая школа №16 (проект)', kk: '№16 жаңа мектеп (жоба)' },
      relocate_stop: { ru: 'Перенос остановки «Бейбарыс»', kk: '«Бейбарыс» аялдамасын көшіру' },
      add_stop: { ru: 'Новая автобусная остановка', kk: 'Жаңа автобус аялдамасы' },
      increase_capacity: { ru: 'Пристройка к школе', kk: 'Мектепке қосымша ғимарат' },
      modify_route: { ru: 'Сокращение интервала маршрута', kk: 'Маршрут интервалын қысқарту' },
      connect_sidewalk: { ru: 'Соединение тротуаров', kk: 'Тротуарларды жалғау' },
    };
    const d = defaults[changeType];
    if (d) setNameRu(lang === 'kk' ? d.kk : d.ru);
  }, [lang, changeType]);

  React.useEffect(() => {
    if (pickedCoord) {
      setLonInput(String(pickedCoord.lon));
      setLatInput(String(pickedCoord.lat));
    }
  }, [pickedCoord]);

  const handleAddChange = async () => {
    if (!canEdit || !activeScenario) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const lon = parseFloat(lonInput);
      const lat = parseFloat(latInput);
      const newChg: ScenarioChange = {
        id: `chg_${Date.now()}`,
        type: changeType,
        name_ru: nameRu,
        name_kk: nameRu,
        cost_kzt_mln: costMln,
      };
      if (changeType === 'add_school') {
        newChg.lon = lon;
        newChg.lat = lat;
        newChg.capacity = capacity;
        newChg.height = 14.5;
      } else if (changeType === 'increase_capacity') {
        newChg.target_school_id = targetSchoolId;
        newChg.added_capacity = addedCapacity;
      } else if (changeType === 'add_crossing') {
        newChg.lon = lon;
        newChg.lat = 44.8485;
        newChg.penalty_sec = 25;
      } else if (changeType === 'connect_sidewalk') {
        newChg.from_coord = [lon - 0.001, lat];
        newChg.to_coord = [lon + 0.001, lat];
      } else if (changeType === 'add_stop' || changeType === 'relocate_stop') {
        newChg.lon = lon;
        newChg.lat = lat;
        newChg.route_id = targetRouteId;
        if (changeType === 'relocate_stop') newChg.target_stop_id = targetStopId;
      } else if (changeType === 'modify_route') {
        newChg.target_route_id = targetRouteId;
        newChg.headway_min = headwayMin;
        newChg.operating_hours = operatingHours;
      }

      if (activeScenario.is_baseline) {
        const autoName =
          lang === 'kk'
            ? `Пайдаланушы сценарийі (${new Date().toLocaleTimeString()})`
            : `Пользовательский сценарий (${new Date().toLocaleTimeString()})`;
        await onCreateScenario(autoName, autoName, [newChg]);
      } else {
        const nextChanges = [...activeScenario.changes, newChg];
        await onUpdateScenario(
          activeScenario.id,
          nextChanges,
          activeScenario.parameters,
          `Добавлено: ${nameRu}`
        );
      }
      onTogglePickCoord(false);
      onClearPickedCoord();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!canEdit || !activeScenario || activeScenario.is_baseline || activeScenario.changes.length === 0)
      return;
    setBusy(true);
    try {
      const trimmed = activeScenario.changes.slice(0, -1);
      await onUpdateScenario(
        activeScenario.id,
        trimmed,
        activeScenario.parameters,
        'Отмена последнего изменения'
      );
    } finally {
      setBusy(false);
    }
  };

  const validation = activeScenario?.metrics_result?.validation;
  const params = activeScenario?.parameters || {
    walk_threshold_min: 15,
    stop_walk_threshold_min: 6,
    departure_time: '07:45',
    use_schedule: true,
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Scenario Selector */}
      <div className="qt-card border rounded-xl p-3 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="font-semibold">{t.scenarioPanel}</span>
          {activeScenario && !activeScenario.is_baseline && canEdit && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => onDuplicateScenario(activeScenario.id)}
                title={t.duplicate}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {activeScenario.preset_code === 'CUSTOM' && (
                <button
                  onClick={() => onDeleteScenario(activeScenario.id)}
                  title="Delete"
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <select
          value={activeScenario?.id || ''}
          onChange={(e) => onSelectScenario(e.target.value)}
          className="w-full qt-input border rounded-lg px-2.5 py-2 focus:outline-none focus:border-teal-500"
        >
          {scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {lang === 'kk' ? s.name_kk : s.name_ru}
            </option>
          ))}
        </select>

        {activeScenario && (
          <p className="text-[11px] qt-muted leading-relaxed">
            {lang === 'kk' ? activeScenario.description_kk : activeScenario.description_ru}
          </p>
        )}

        {/* Create blank custom scenario */}
        {canEdit && (
          <div className="flex gap-1.5 pt-1">
            <input
              type="text"
              value={newScenName}
              onChange={(e) => setNewScenName(e.target.value)}
              placeholder={lang === 'kk' ? 'Жаңа жоба атауы...' : 'Название нового проекта...'}
              className="flex-1 qt-input border rounded-lg px-2.5 py-1.5"
            />
            <button
              disabled={busy || !newScenName.trim()}
              onClick={async () => {
                setBusy(true);
                await onCreateScenario(newScenName.trim(), newScenName.trim(), []);
                setNewScenName('');
                setBusy(false);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              {lang === 'kk' ? 'Құру' : 'Создать'}
            </button>
          </div>
        )}
      </div>

      {/* Validation Status */}
      {validation && (
        <div
          className={`rounded-xl p-2.5 border flex items-start gap-2 ${
            validation.valid && validation.issues.length === 0
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-200'
              : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-200'
          }`}
        >
          {validation.valid && validation.issues.length === 0 ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="text-[11px] space-y-1">
            {validation.issues.length === 0 ? (
              <span>
                {lang === 'kk'
                  ? 'Желі мен аумақ шекарасы тексерілді — есептеуге дайын.'
                  : 'Границы территории и связность сети проверены — модель готова.'}
              </span>
            ) : (
              validation.issues.map((iss: any, i: number) => (
                <div key={i}>{lang === 'kk' ? iss.message_kk : iss.message_ru}</div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Active Scenario Changes List */}
      {activeScenario && (
        <div className="qt-card border rounded-xl p-3 space-y-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-semibold whitespace-nowrap">
              {lang === 'kk' ? 'Енгізілген өзгерістер' : 'Изменения в модели'} ({activeScenario.changes.length})
            </span>
            {canEdit && !activeScenario.is_baseline && activeScenario.changes.length > 0 && (
              <div className="flex gap-1.5">
                <button
                  onClick={handleUndo}
                  disabled={busy}
                  className="px-2 py-1 rounded qt-card-soft border flex items-center gap-1"
                >
                  <Undo2 className="w-3 h-3" />
                  {t.undoChange}
                </button>
                <button
                  onClick={() => onSelectScenario('scen_baseline')}
                  className="px-2 py-1 rounded qt-card-soft border text-amber-600 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {activeScenario.changes.length === 0 ? (
            <div className="text-[11px] qt-muted italic">
              {lang === 'kk'
                ? 'Базалық күй (өзгерістер жоқ).'
                : 'Базовое состояние (без изменений).'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {activeScenario.changes.map((c, idx) => (
                <div
                  key={c.id || idx}
                  className="flex items-center justify-between qt-card-soft border border-amber-500/40 rounded-lg px-2.5 py-1.5"
                >
                  <div>
                    <div className="font-medium text-amber-600 dark:text-amber-200">
                      {lang === 'kk' ? c.name_kk || c.name_ru : c.name_ru}
                    </div>
                    <div className="text-[10px] qt-muted">
                      {({
                        add_crossing: lang === 'kk' ? 'Жаяу өткел' : 'Пешеходный переход',
                        add_school: lang === 'kk' ? 'Жаңа мектеп' : 'Новая школа',
                        increase_capacity: lang === 'kk' ? 'Сыйымдылықты арттыру' : 'Увеличение вместимости',
                        connect_sidewalk: lang === 'kk' ? 'Тротуар байланысы' : 'Соединение тротуаров',
                        add_stop: lang === 'kk' ? 'Жаңа аялдама' : 'Новая остановка',
                        relocate_stop: lang === 'kk' ? 'Аялдаманы көшіру' : 'Перенос остановки',
                        modify_route: lang === 'kk' ? 'Маршрутты түзету' : 'Изменение маршрута',
                      } as Record<string, string>)[c.type] || c.type}
                      {c.capacity ? ` · ${c.capacity} ${t.seatsUnit}` : ''}
                      {c.headway_min ? ` · ${c.headway_min} мин` : ''}
                      {c.cost_kzt_mln ? ` · ${c.cost_kzt_mln} ${t.mlnKzt}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Calculation Parameters */}
      {activeScenario && canEdit && (
        <div className="qt-card border rounded-xl p-3 space-y-2 shadow-sm">
          <div className="font-semibold">
            {lang === 'kk' ? 'Есептеу параметрлері' : 'Параметры расчёта'}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">
                {lang === 'kk' ? 'Жөнелту уақыты' : 'Время отправления'}
              </span>
              <input
                type="text"
                value={params.departure_time || '07:45'}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateScenario(
                    activeScenario.id,
                    activeScenario.changes,
                    { ...params, departure_time: val },
                    'Время отправления'
                  );
                }}
                className="w-full qt-input border rounded px-2 py-1 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] qt-muted">
                {lang === 'kk' ? 'Күту есебі' : 'Режим ожидания'}
              </span>
              <select
                value={params.use_schedule ? 'schedule' : 'headway'}
                onChange={(e) =>
                  onUpdateScenario(
                    activeScenario.id,
                    activeScenario.changes,
                    { ...params, use_schedule: e.target.value === 'schedule' },
                    'Режим расписания'
                  )
                }
                className="w-full qt-input border rounded px-2 py-1"
              >
                <option value="schedule">
                  {lang === 'kk' ? 'Кесте бойынша' : 'По расписанию'}
                </option>
                <option value="headway">
                  {lang === 'kk' ? 'Интервал (H/2)' : 'По интервалу (H/2)'}
                </option>
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Add Infrastructure Change Form */}
      {canEdit ? (
        <div className="qt-card border border-teal-500/40 rounded-xl p-3 space-y-2.5 shadow-sm">
          <div className="font-semibold text-teal-600 flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            {t.addChangeTitle}
          </div>

          <select
            value={changeType}
            onChange={(e) => {
              const v = e.target.value as ScenarioChange['type'];
              setChangeType(v);
              if (v === 'add_crossing') {
                setNameRu(lang === 'kk' ? 'Жаңа жаяу өткел' : 'Новый пешеходный переход');
                setCostMln(38);
              } else if (v === 'add_school') {
                setNameRu(lang === 'kk' ? '№16 жаңа мектеп (жоба)' : 'Новая школа №16 (проект)');
                setCostMln(3200);
              } else if (v === 'relocate_stop') {
                setNameRu(lang === 'kk' ? '«Бейбарыс» аялдамасын көшіру' : 'Перенос остановки «Бейбарыс»');
                setCostMln(16);
              } else if (v === 'add_stop') {
                setNameRu(lang === 'kk' ? 'Жаңа автобус аялдамасы' : 'Новая автобусная остановка');
                setCostMln(14);
              } else if (v === 'increase_capacity') {
                setNameRu(lang === 'kk' ? 'Мектепке қосымша ғимарат' : 'Пристройка к школе');
                setCostMln(650);
              } else if (v === 'modify_route') {
                setNameRu(lang === 'kk' ? 'Маршрут интервалын қысқарту' : 'Сокращение интервала маршрута');
                setCostMln(12);
              } else {
                setNameRu(lang === 'kk' ? 'Тротуарларды жалғау' : 'Соединение тротуаров');
                setCostMln(24);
              }
            }}
            className="w-full qt-input border rounded-lg px-2.5 py-1.5"
          >
            <option value="add_crossing">
              {lang === 'kk' ? 'Жаңа жаяу жүргінші өткелі' : 'Добавить пешеходный переход'}
            </option>
            <option value="add_school">
              {lang === 'kk' ? 'Жаңа мектеп қосу' : 'Добавить новую школу'}
            </option>
            <option value="increase_capacity">
              {lang === 'kk' ? 'Мектеп сыйымдылығын арттыру' : 'Увеличить вместимость школы'}
            </option>
            <option value="connect_sidewalk">
              {lang === 'kk' ? 'Екі тротуарды жалғау' : 'Соединить участки тротуара'}
            </option>
            <option value="add_stop">
              {lang === 'kk' ? 'Жаңа аялдама қосу' : 'Добавить остановку'}
            </option>
            <option value="relocate_stop">
              {lang === 'kk' ? 'Аялдаманы көшіру' : 'Перенести остановку'}
            </option>
            <option value="modify_route">
              {lang === 'kk' ? 'Маршрут интервалын/уақытын өзгерту' : 'Изменить маршрут / интервал'}
            </option>
          </select>

          <input
            type="text"
            value={nameRu}
            onChange={(e) => setNameRu(e.target.value)}
            className="w-full qt-input border rounded-lg px-2.5 py-1.5"
            placeholder={lang === 'kk' ? 'Өзгеріс атауы' : 'Название изменения'}
          />

          {['add_school', 'add_crossing', 'connect_sidewalk', 'add_stop', 'relocate_stop'].includes(
            changeType
          ) && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={lonInput}
                  onChange={(e) => setLonInput(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 tabular-nums"
                  placeholder="Lon"
                />
                <input
                  type="text"
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100 tabular-nums"
                  placeholder="Lat"
                />
              </div>
              <button
                type="button"
                onClick={() => onTogglePickCoord(!pickCoordinateMode)}
                className={`w-full py-1.5 px-2.5 rounded-lg border font-medium flex items-center justify-center gap-1.5 transition ${
                  pickCoordinateMode
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-slate-600'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                {t.clickMapHint}
              </button>
            </div>
          )}

          {changeType === 'add_school' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">
                  {lang === 'kk' ? 'Сыйымдылығы' : 'Вместимость (мест)'}
                </span>
                <input
                  type="number"
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400">
                  {lang === 'kk' ? 'Құны (млн ₸)' : 'Затраты (млн ₸)'}
                </span>
                <input
                  type="number"
                  value={costMln}
                  onChange={(e) => setCostMln(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
                />
              </label>
            </div>
          )}

          {changeType === 'increase_capacity' && (
            <div className="grid grid-cols-2 gap-2">
              <select
                value={targetSchoolId}
                onChange={(e) => setTargetSchoolId(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
              >
                <option value="sch_1">Лицей №1</option>
                <option value="sch_2">Школа №101</option>
                <option value="sch_3">Гимназия №23</option>
              </select>
              <input
                type="number"
                value={addedCapacity}
                onChange={(e) => setAddedCapacity(Number(e.target.value))}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
              />
            </div>
          )}

          {changeType === 'relocate_stop' && (
            <select
              value={targetStopId}
              onChange={(e) => setTargetStopId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
            >
              <option value="stop_4">Ост. «Ул. Бейбарыса»</option>
              <option value="stop_3">Ост. «Ул. Айтеке би»</option>
              <option value="stop_5">Ост. «Казыбек би»</option>
            </select>
          )}

          {changeType === 'modify_route' && (
            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={targetRouteId}
                onChange={(e) => setTargetRouteId(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
              >
                <option value="route_7">№7</option>
                <option value="route_12">№12</option>
              </select>
              <input
                type="number"
                value={headwayMin}
                onChange={(e) => setHeadwayMin(Number(e.target.value))}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
                title="Интервал (мин)"
              />
              <input
                type="text"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-100"
              />
            </div>
          )}

          {errorMsg && <div className="text-rose-400 text-[11px]">{errorMsg}</div>}

          <button
            disabled={busy}
            onClick={handleAddChange}
            className="w-full py-2 px-3 rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition"
          >
            <Play className="w-3.5 h-3.5" />
            {busy ? '...' : t.recalculate}
          </button>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 text-amber-300 text-[11px]">
          {t.noPermission}
        </div>
      )}

      {/* Version History */}
      {activeScenario?.versions && activeScenario.versions.length > 0 && (
        <div className="bg-[#0F1B2E]/90 border border-slate-700/70 rounded-xl p-3 space-y-2">
          <div className="font-semibold text-slate-200 flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5 text-sky-400" />
            {lang === 'kk' ? 'Нұсқалар тарихы' : 'Версии сценария'}
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {activeScenario.versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between bg-slate-950/70 px-2 py-1.5 rounded border border-slate-800"
              >
                <div>
                  <span className="font-semibold text-sky-300">v{v.version_number}</span>{' '}
                  <span className="text-slate-300">{lang === 'kk' ? v.note_kk : v.note_ru}</span>
                  <div className="text-[10px] text-slate-500">{v.dataset_version}</div>
                </div>
                {canEdit && !activeScenario.is_baseline && (
                  <button
                    onClick={() => onRevertVersion(activeScenario.id, v.id)}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    {lang === 'kk' ? 'Қайтару' : 'Откат'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
