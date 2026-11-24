import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  Activity, AlertCircle, Armchair, ArrowDown, ArrowUp, Clock3, CloudSun,
  CreditCard, DoorClosed, DoorOpen, Fan, Gauge, Lightbulb, LogOut, Minus,
  Play, Plus, Power, RotateCcw, ShieldCheck, ShieldX, Snowflake, Sun,
  Thermometer, Wind, Zap,
} from 'lucide-react';

type Zone = {
  id: string;
  name: string;
  type: string;
  temp: number;
  target: number;
  people: number;
  co2: number;
  daylight: number;
  mode: 'auto' | 'manual';
  manual: 'heat' | 'cool' | 'off';
};
type FeedItem = { id: number; text: string; time: string };
type HvacState = 'heat' | 'cool' | 'off';
type AccessResult = 'granted' | 'denied' | 'exit' | null;

const initialZones: Zone[] = [
  { id: 'lobby', name: 'Մուտքի սրահ', type: 'Մուտքի հարկ · ընդհանուր գոտի', temp: 20.8, target: 22, people: 0, co2: 520, daylight: 18, mode: 'auto', manual: 'off' },
  { id: 'studio', name: 'Ուսումնական սենյակ', type: 'Արևելյան թև · 2-րդ հարկ', temp: 18.7, target: 21, people: 0, co2: 460, daylight: 22, mode: 'auto', manual: 'off' },
  { id: 'meeting', name: 'Հանդիպումների սենյակ', type: 'Արևմտյան թև · 1-ին հարկ', temp: 22.6, target: 22, people: 0, co2: 510, daylight: 16, mode: 'auto', manual: 'off' },
  { id: 'library', name: 'Ընթերցասրահ', type: 'Հյուսիսային թև · 3-րդ հարկ', temp: 19.9, target: 21, people: 0, co2: 480, daylight: 28, mode: 'auto', manual: 'off' },
];
const outdoorTemp = 13.6;
const EMPTY_SETBACK = 19;
const queryClient = new QueryClient();
const accessCards = [
  { id: 'staff-204', label: 'Աշխատակից · AS-204', authorized: true },
  { id: 'visitor-018', label: 'Այցելու · V-018', authorized: true },
  { id: 'unknown-000', label: 'Չգրանցված քարտ · X-000', authorized: false },
] as const;
const comfortRange = (target: number) => `${(target - 0.5).toFixed(1)}–${(target + 0.5).toFixed(1)}°C`;
const effectiveTarget = (zone: Zone) => zone.people > 0 ? zone.target : EMPTY_SETBACK;
const isLightOn = (zone: Zone) => zone.people > 0 && zone.daylight < 55;
const getHvacState = (zone: Zone): HvacState => {
  if (zone.mode === 'manual') return zone.manual;
  const target = effectiveTarget(zone);
  if (zone.temp < target - 0.25) return 'heat';
  if (zone.temp > target + 0.25) return 'cool';
  return 'off';
};

function Home() {
  const [zones, setZones] = useState<Zone[]>(initialZones);
  const [selectedId, setSelectedId] = useState('studio');
  const [running, setRunning] = useState(true);
  const [peopleAmount, setPeopleAmount] = useState(1);
  const [selectedCardId, setSelectedCardId] = useState<(typeof accessCards)[number]['id']>('staff-204');
  const [doorOpen, setDoorOpen] = useState(false);
  const [accessResult, setAccessResult] = useState<AccessResult>(null);
  const doorTimerRef = useRef<number | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([
    { id: 3, text: 'Բոլոր սենյակները դատարկ են․ լույսերն անջատված են, ջերմակարգիչը՝ 19°C խնայող ռեժիմում', time: 'Հիմա' },
    { id: 2, text: 'Շենքի սենսորներն ու կառավարման կանոնները պատրաստ են փորձարկման', time: 'Հիմա' },
    { id: 1, text: 'Սիմուլյացիան պատրաստ է․ մարդկանց մուտքն ու ելքն են գործարկում համակարգերը', time: 'Հիմա' },
  ]);
  const [clock, setClock] = useState(0);
  const zone = zones.find((item) => item.id === selectedId) ?? zones[0];
  const target = effectiveTarget(zone);
  const hvacState = useMemo(() => getHvacState(zone), [zone]);
  const lightingOn = isLightOn(zone);
  const ventilationOn = zone.people > 0 && zone.co2 >= 850;
  const occupiedCount = zones.filter((item) => item.people > 0).length;

  const addFeed = (text: string) => {
    setFeed((items) => [{ id: Date.now() + Math.random(), text, time: 'Հիմա' }, ...items].slice(0, 8));
  };
  const updateZone = (patch: Partial<Zone>, message?: string) => {
    const before = zone;
    const after = { ...before, ...patch };
    setZones((current) => current.map((item) => item.id === selectedId ? { ...item, ...patch } : item));
    if (message) addFeed(message);
    if (isLightOn(before) !== isLightOn(after)) {
      addFeed(isLightOn(after)
        ? `Լուսավորությունը միացավ․ ${after.name} սենյակում մարդիկ կան, ցերեկային լույսը՝ ${after.daylight}%`
        : `Լուսավորությունն անջատվեց․ ${after.people === 0 ? 'սենյակը դատարկ է' : 'ցերեկային լույսը բավարար է'} (${after.name})`);
    }
    if (before.people > 0 && after.people === 0) {
      addFeed(`Ջերմակարգիչը անցավ դատարկ սենյակի ռեժիմի․ թիրախը ${after.target.toFixed(1)}°C-ից դարձավ ${EMPTY_SETBACK}°C`);
    } else if (before.people === 0 && after.people > 0) {
      addFeed(`Ջերմակարգիչը անցավ հարմարավետության ռեժիմի․ դատարկ սենյակի ${EMPTY_SETBACK}°C թիրախից՝ ${after.target.toFixed(1)}°C`);
    }
  };
  const enterPeople = () => {
    const amount = Math.max(1, Math.min(99, Math.floor(Number(peopleAmount) || 1)));
    const before = zone;
    const people = before.people + amount;
    updateZone({ people }, `${amount} ${amount === 1 ? 'մարդ մտավ' : 'մարդ մտան'} «${zone.name}»․ այժմ ներսում՝ ${people}`);
  };
  const leavePeople = () => {
    if (zone.people === 0) return;
    const amount = Math.max(1, Math.min(zone.people, Math.floor(Number(peopleAmount) || 1)));
    const people = Math.max(0, zone.people - amount);
    updateZone({ people }, `${amount} ${amount === 1 ? 'մարդ դուրս եկավ' : 'մարդ դուրս եկան'} «${zone.name}»-ից․ այժմ ներսում՝ ${people}`);
  };
  const openAccessDoor = () => {
    setDoorOpen(true);
    if (doorTimerRef.current !== null) window.clearTimeout(doorTimerRef.current);
    doorTimerRef.current = window.setTimeout(() => {
      setDoorOpen(false);
      doorTimerRef.current = null;
      addFeed('Մուտքի դուռը ավտոմատ փակվեց և կողպվեց');
    }, 2200);
    addFeed('Մուտքի դուռը բացվեց կարճ ժամանակով');
  };
  const scanAccessCard = () => {
    if (doorOpen) return;
    const card = accessCards.find((item) => item.id === selectedCardId);
    if (!card?.authorized) {
      setAccessResult('denied');
      addFeed(`Մուտքը մերժվեց․ ${card?.label ?? 'քարտը'} արտոնված չէ`);
      return;
    }

    const lobby = zones.find((item) => item.id === 'lobby');
    if (!lobby) return;
    const updatedLobby = { ...lobby, people: lobby.people + 1 };
    setZones((current) => current.map((item) => item.id === 'lobby' ? updatedLobby : item));
    setSelectedId('lobby');
    setAccessResult('granted');
    if (!isLightOn(lobby) && isLightOn(updatedLobby)) {
      addFeed(`Լուսավորությունը միացավ․ ${lobby.name} սենյակում մարդ կա, ցերեկային լույսը՝ ${lobby.daylight}%`);
    }
    if (lobby.people === 0) {
      addFeed(`Ջերմակարգիչը անցավ հարմարավետության ռեժիմի․ դատարկ սենյակի ${EMPTY_SETBACK}°C թիրախից՝ ${lobby.target.toFixed(1)}°C`);
    }
    addFeed(`Մուտքը թույլատրվեց․ ${card.label} քարտը հաստատվեց`);
    openAccessDoor();
  };
  const simulateFreeExit = () => {
    if (doorOpen) return;
    const lobby = zones.find((item) => item.id === 'lobby');
    if (!lobby || lobby.people === 0) return;
    const updatedLobby = { ...lobby, people: lobby.people - 1 };
    setZones((current) => current.map((item) => item.id === 'lobby' ? updatedLobby : item));
    setSelectedId('lobby');
    setAccessResult('exit');
    if (isLightOn(lobby) && !isLightOn(updatedLobby)) {
      addFeed(`Լուսավորությունն անջատվեց․ ${updatedLobby.name} սենյակը դատարկ է`);
    }
    if (updatedLobby.people === 0) {
      addFeed(`Ջերմակարգիչը անցավ դատարկ սենյակի ռեժիմի․ թիրախը ${lobby.target.toFixed(1)}°C-ից դարձավ ${EMPTY_SETBACK}°C`);
    }
    addFeed('Ազատ ելք․ ելքի սենսորը գրանցեց մեկ մարդու դուրս գալը');
    openAccessDoor();
  };
  const setMode = (mode: 'auto' | 'manual') => {
    if (zone.mode === mode) return;
    updateZone({ mode }, mode === 'auto' ? 'Կլիմայի կառավարումը վերադարձավ ավտոմատ ռեժիմի' : 'Կլիմայի ձեռքով կառավարումը միացված է');
    addFeed(`Ջերմակարգիչի ռեժիմի փոփոխություն․ ${mode === 'auto' ? 'ավտոմատ կառավարում' : 'ձեռքով կառավարում'}`);
  };
  const setManual = (manual: Zone['manual']) => {
    if (zone.manual === manual) return;
    updateZone({ manual }, `Ձեռքով ընտրվեց ${manual === 'heat' ? 'տաքացումը' : manual === 'cool' ? 'հովացումը' : 'անջատված վիճակը'}`);
  };
  const setDaylight = (daylight: number) => {
    if (daylight === zone.daylight) return;
    updateZone({ daylight }, `Ցերեկային լույսի սենսորը սահմանվեց ${daylight}%`);
  };
  const reset = () => {
    setZones(initialZones.map((item) => ({ ...item })));
    setSelectedId('studio');
    setPeopleAmount(1);
    setSelectedCardId('staff-204');
    setDoorOpen(false);
    setAccessResult(null);
    if (doorTimerRef.current !== null) {
      window.clearTimeout(doorTimerRef.current);
      doorTimerRef.current = null;
    }
    setRunning(true);
    setClock(0);
    setFeed([{ id: Date.now(), text: 'Սիմուլյացիան վերակայվեց․ բոլոր գոտիները դատարկ են, ջերմակարգիչի դատարկ սենյակի թիրախը՝ 19°C', time: 'Հիմա' }]);
  };

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setZones((current) => current.map((item) => {
        const active = getHvacState(item);
        const drift = (outdoorTemp - item.temp) * 0.0018;
        const adjustment = active === 'heat' ? 0.075 : active === 'cool' ? -0.075 : 0;
        const next = Math.max(15, Math.min(30, item.temp + adjustment + drift));
        return { ...item, temp: Number(next.toFixed(1)) };
      }));
      setClock((value) => value + 1);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => () => {
    if (doorTimerRef.current !== null) window.clearTimeout(doorTimerRef.current);
  }, []);

  const currentMinutes = String(9 + Math.floor(clock / 30)).padStart(2, '0');
  const currentSeconds = String((clock * 2) % 60).padStart(2, '0');
  const hvacArm = hvacState === 'heat' ? 'Տաքացնում է' : hvacState === 'cool' ? 'Հովացնում է' : 'Սպասման ռեժիմ';
  const difference = target - zone.temp;
  const roomButton = (id: string, title: string) => {
    const item = zones.find((candidate) => candidate.id === id)!;
    const lit = isLightOn(item);
    return <button
      key={id}
      type="button"
      className={`building-room ${lit ? 'lit' : ''} ${selectedId === id ? 'selected' : ''}`}
      onClick={() => setSelectedId(id)}
      aria-pressed={selectedId === id}
      aria-label={`${title}, ${item.people} մարդ, լուսավորությունը ${lit ? 'միացված է' : 'անջատված է'}`}
      data-testid={`building-room-${id}`}
    >
      <span className="building-room-name">{title}</span>
      <span className="room-window" aria-hidden="true" />
      {item.people > 0 && <span className="room-people" data-testid={`building-people-${id}`}><Armchair size={11} /> {item.people}</span>}
    </button>;
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Activity size={20} strokeWidth={2.4} /></span><span>Խելացի շենքի լաբորատորիա</span></div>
        <div className="topbar-right"><span className="top-time" data-testid="text-simulation-time"><Clock3 size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Սիմուլյացիայի ժամանակը՝ {currentMinutes}:{currentSeconds}</span><span className="demo-pill">ՈՒՍՈՒՄՆԱԿԱՆ ՍԻՄՈՒԼՅԱՑԻԱ</span></div>
      </header>

      <main className="main-wrap">
        <section className="intro">
          <div><div className="eyebrow">ՎԻՐՏՈՒԱԼ ՇԵՆՔ · ՈՒՍՈՒՄՆԱԿԱՆ ԼԱԲ</div><h1>Մարդը մտնում է։<br className="mobile-break" /> Շենքը պատասխանում է։</h1><p>Փորձարկեք, թե ինչպես են մարդիկ, լույսն ու սենսորները փոխում սենյակի պայմանները։</p></div>
          <div className="weather-chip"><span className="weather-icon"><CloudSun size={22} /></span><div><strong>{outdoorTemp.toFixed(1)}°C</strong><span>Դրսի ջերմաստիճան · կայուն</span></div></div>
        </section>

        <div className="dashboard-grid">
          <aside className="panel zone-panel">
            <div className="section-heading"><h2>Շենքի գոտիները</h2><small>04 գոտի</small></div>
            <div className="zone-list" role="list" aria-label="Շենքի գոտիներ">
              {zones.map((item, index) => (
                <button key={item.id} type="button" className={`zone-button ${selectedId === item.id ? 'active' : ''}`} onClick={() => setSelectedId(item.id)} aria-pressed={selectedId === item.id} data-testid={`select-zone-${item.id}`}>
                  <span className="zone-icon">{index === 0 ? <Activity size={16} /> : index === 1 ? <Armchair size={16} /> : index === 2 ? <Wind size={16} /> : <Lightbulb size={16} />}</span>
                  <span className="zone-meta"><strong>{item.name}</strong><span>{item.people > 0 ? `${item.people} մարդ ներկա է` : 'Դատարկ · 19°C խնայող ռեժիմ'}</span></span>
                  <span className="zone-temp" data-testid={`zone-temperature-${item.id}`}>{item.temp.toFixed(1)}°</span>
                </button>
              ))}
            </div>
            <div className="zone-summary"><span>Մարդիկ շենքում</span><strong data-testid="building-occupancy-total">{zones.reduce((sum, item) => sum + item.people, 0)} մարդ · {occupiedCount} գոտի</strong></div>
          </aside>

          <section className="center-column" aria-label="Շենքի և ընտրված գոտու կառավարում">
            <section className="panel building-panel" aria-label="Շենքի հատակագիծ">
              <div className="section-heading"><h2>Շենքի կենդանի տեսքը</h2><small className="building-caption">Ընտրեք սենյակ՝ գոտին կառավարելու համար</small></div>
              <div className="building-art">
                <div className="building-body">
                  <div className="roofline" />
                  <div className="floor-row">
                    <div className="floor-label"><strong>03</strong> ՀԱՐԿ</div>
                    {roomButton('library', 'Ընթերցասրահ')}
                    <div className="building-room" aria-hidden="true"><span className="building-room-name">Միջանցք</span><span className="room-window" /></div>
                  </div>
                  <div className="floor-row">
                    <div className="floor-label"><strong>02</strong> ՀԱՐԿ</div>
                    {roomButton('studio', 'Ուսումնական սենյակ')}
                    <div className="building-room" aria-hidden="true"><span className="building-room-name">Միջանցք</span><span className="room-window" /></div>
                  </div>
                  <div className="floor-row">
                    <div className="floor-label"><strong>01</strong> ՀԱՐԿ</div>
                    {roomButton('lobby', 'Մուտքի սրահ')}
                    {roomButton('meeting', 'Հանդիպումների սենյակ')}
                  </div>
                </div>
                <div className="building-legend"><span className="legend-item"><i className="legend-swatch glow" /> Ավտոմատ լույսը միացված է</span><span className="legend-item"><i className="legend-swatch" /> Լույսն անջատված է</span><span className="legend-item"><Armchair size={11} /> Ներկաների քանակը</span></div>
              </div>
            </section>

            <section className="panel access-panel" aria-label="Մուտքի վերահսկման սիմուլյացիա">
              <div className="section-heading">
                <div>
                  <h2>Մուտքի վերահսկում</h2>
                  <small>Քարտային անցակետ · ցուցադրական ռեժիմ</small>
                </div>
                <span className={`access-chip ${doorOpen ? 'open' : 'secured'}`}>
                  {doorOpen ? <DoorOpen size={14} /> : <ShieldCheck size={14} />}
                  {doorOpen ? 'Դուռը բաց է' : 'Կողպված է'}
                </span>
              </div>
              <div className={`access-status ${doorOpen ? 'open' : 'secured'}`} data-testid="access-door-status" aria-live="polite">
                <span className="access-door-icon">{doorOpen ? <DoorOpen size={21} /> : <DoorClosed size={21} />}</span>
                <span className="access-status-copy">
                  <strong>{doorOpen ? 'Մուտքը թույլատրված է' : 'Անցակետը պատրաստ է'}</strong>
                  <small>{doorOpen ? 'Դուռը շուտով ավտոմատ կփակվի և կկողպվի' : 'Ընտրեք քարտ և սեղմեք «Ստուգել քարտը»'}</small>
                </span>
                <span className="access-reader"><span />ՔԱՐՏ ԸՆԹԵՐՑՈՂ</span>
              </div>
              <div className="access-controls">
                <div className="access-card-select">
                  <label htmlFor="access-card">Մուտքի քարտ</label>
                  <select id="access-card" value={selectedCardId} onChange={(event) => setSelectedCardId(event.target.value as (typeof accessCards)[number]['id'])} data-testid="access-card-select">
                    {accessCards.map((card) => <option key={card.id} value={card.id}>{card.label}</option>)}
                  </select>
                </div>
                <div className="access-actions">
                  <button type="button" className="access-primary" onClick={scanAccessCard} disabled={doorOpen} data-testid="access-scan-card">
                    <CreditCard size={15} /> Ստուգել քարտը
                  </button>
                  <button type="button" className="access-exit" onClick={simulateFreeExit} disabled={doorOpen || !zones.find((item) => item.id === 'lobby')?.people} data-testid="access-free-exit">
                    <LogOut size={15} /> Ազատ ելք
                  </button>
                </div>
              </div>
              <p className={`access-result ${accessResult ?? 'idle'}`} role="status" aria-live="polite" data-testid="access-last-result">
                {accessResult === 'granted' ? <><ShieldCheck size={14} /> Մուտքը թույլատրվեց․ մարդը գրանցվեց մուտքի սրահում</> :
                  accessResult === 'denied' ? <><ShieldX size={14} /> Մուտքը մերժվեց․ քարտն արտոնված չէ</> :
                    accessResult === 'exit' ? <><LogOut size={14} /> Ելքը գրանցվեց առանց քարտի</> :
                      'Սա միայն սիմուլյացիա է, իրական դռան չի միացված։'}
              </p>
            </section>

            <article className="room-card" data-testid="card-selected-zone">
              <div className="room-card-top"><div><div className="eyebrow" style={{ color: '#52796a' }}>ԸՆՏՐՎԱԾ ԳՈՏԻ · {zone.people > 0 ? 'ԶԲԱՂԵՑՎԱԾ' : 'ԴԱՏԱՐԿ'}</div><h2>{zone.name}</h2><span className="sub">{zone.type}</span></div><span className="live-pill"><span className={running ? 'live-dot pulse' : 'live-dot'} />{running ? 'ՍԻՄՈՒԼՅԱՑԻԱՆ ԳՈՐԾՈՒՄ Է' : 'ԴԱԴԱՐԵՑՎԱԾ Է'}</span></div>
              <div className="temp-readout"><span className="temp-big" data-testid="reading-current-temperature">{zone.temp.toFixed(1)}</span><span className="temp-unit">°C</span></div>
              <div className="temp-target" data-testid="text-thermostat-target">{zone.people > 0 ? 'Հարմարավետության թիրախ' : 'Դատարկ սենյակի թիրախ'} <b>{target.toFixed(1)}°C</b><br /><span>{zone.people > 0 ? `Նորմալ միջակայք՝ ${comfortRange(zone.target)}` : 'Խնայող ջերմաստիճան · 19°C'}</span></div>
              <div className="room-illustration" aria-hidden="true"><div className="window" /><div className="plant" /><div className="room-floor" /></div>
            </article>

            <section className="occupancy-control" aria-label="Մարդկանց մուտքի և ելքի կառավարում">
              <div className="occupancy-copy"><strong>Փորձարկել մարդկանց շարժը</strong><span>Մուտքն անմիջապես կառավարում է լույսը․ ջերմաստիճանը փոխվում է աստիճանաբար։</span></div>
              <div className="occupancy-actions">
                <label className="sr-only" htmlFor="people-amount">Մարդկանց քանակ</label>
                <input id="people-amount" className="count-input" type="number" min="1" max="99" step="1" value={peopleAmount} aria-label="Մարդկանց քանակ" data-testid="input-people-count" onChange={(event) => setPeopleAmount(Math.max(1, Math.min(99, Number(event.target.value) || 1)))} />
                <button type="button" onClick={enterPeople} data-testid="button-person-enter"><Plus size={14} /> Մուտք</button>
                <button type="button" className="leave" onClick={leavePeople} disabled={zone.people === 0} data-testid="button-person-leave"><Minus size={14} /> Ելք</button>
              </div>
            </section>

            <div className="controller-row">
              <section className="panel control-card">
                <div className="control-head"><div className="control-label"><span className="iconbox"><Thermometer size={16} /></span><div><h3>Հարմարավետության թիրախ</h3><p className="control-sub">{zone.people > 0 ? 'Օգտագործվում է, երբ մարդիկ ներկա են' : `Կակտիվանա մուտքի դեպքում · հիմա ${EMPTY_SETBACK}°C`}</p></div></div></div>
                <div className="range-line"><span>Սահմանված արժեք</span><strong data-testid="text-target-setting">{zone.target.toFixed(1)}°C</strong></div>
                <input aria-label="Հարմարավետության ջերմաստիճանի թիրախ" data-testid="input-temperature-target" type="range" min="18" max="26" step=".5" value={zone.target} onChange={(event) => updateZone({ target: Number(event.target.value) }, 'Հարմարավետության ջերմաստիճանի թիրախը փոխվեց')} />
                <div className="range-caption"><span>18°C · զով</span><span>26°C · տաք</span></div>
              </section>

              <section className="panel control-card">
                <div className="control-head"><div className="control-label"><span className="iconbox"><Fan size={16} /></span><div><h3>Կլիմայի կառավարում</h3><p className="control-sub">{hvacArm} · {zone.mode === 'auto' ? 'կարգավորիչ' : 'ձեռքով'}</p></div></div></div>
                <div className="mode-segment" aria-label="Կլիմայի կառավարման ռեժիմ">
                  <button type="button" className={zone.mode === 'auto' ? 'selected' : ''} onClick={() => setMode('auto')} aria-pressed={zone.mode === 'auto'} data-testid="button-hvac-auto">Ավտոմատ</button>
                  <button type="button" className={zone.mode === 'manual' ? 'selected' : ''} onClick={() => setMode('manual')} aria-pressed={zone.mode === 'manual'} data-testid="button-hvac-manual">Ձեռքով</button>
                </div>
                {zone.mode === 'auto' ? <div className="manual-controls"><span>Տարբերություն ակտիվ թիրախից <b style={{ color: '#315f58' }}>{difference > 0 ? '+' : ''}{difference.toFixed(1)}°</b></span><span className="action-buttons"><button type="button" className="active" aria-label="Ավտոմատ կառավարման կարգավիճակ" data-testid="status-auto-hvac">{hvacState === 'heat' ? <ArrowUp size={12} /> : hvacState === 'cool' ? <ArrowDown size={12} /> : <Power size={12} />}{hvacState === 'heat' ? ' Տաքացում' : hvacState === 'cool' ? ' Հովացում' : ' Սպասում'}</button></span></div> :
                  <div className="manual-controls"><span>Ընտրեք սարքի վիճակը</span><span className="action-buttons">
                    <button type="button" className={zone.manual === 'heat' ? 'active' : ''} onClick={() => setManual('heat')} aria-pressed={zone.manual === 'heat'} data-testid="button-hvac-heat"><ArrowUp size={11} /> Տաք</button>
                    <button type="button" className={zone.manual === 'cool' ? 'active' : ''} onClick={() => setManual('cool')} aria-pressed={zone.manual === 'cool'} data-testid="button-hvac-cool"><Snowflake size={11} /> Սառը</button>
                    <button type="button" className={zone.manual === 'off' ? 'active' : ''} onClick={() => setManual('off')} aria-pressed={zone.manual === 'off'} data-testid="button-hvac-off"><Power size={11} /> Անջատել</button>
                  </span></div>}
              </section>
            </div>

            <section className="panel actuator-card">
              <div className="section-heading"><h2>Սարքավորումների վիճակ</h2><small>Այս գոտում հիմա</small></div>
              <div className="actuators">
                <div className={`actuator ${hvacState !== 'off' ? 'on' : ''}`} data-testid="status-hvac"><span className="actuator-icon"><Fan size={18} /></span><span>Կլիմա</span><strong>{hvacState === 'heat' ? 'Տաքացնում է' : hvacState === 'cool' ? 'Հովացնում է' : 'Սպասման մեջ'}</strong></div>
                <div className={`actuator ${lightingOn ? 'on' : ''}`} data-testid="status-lighting"><span className="actuator-icon"><Lightbulb size={18} /></span><span>Լուսավորություն</span><strong>{lightingOn ? 'Միացված է' : 'Անջատված է'}</strong></div>
                <div className={`actuator ${ventilationOn ? 'on' : ''}`} data-testid="status-ventilation"><span className="actuator-icon"><Wind size={18} /></span><span>Օդափոխություն</span><strong>{ventilationOn ? 'Միացված է' : 'Սպասման մեջ'}</strong></div>
              </div>
            </section>
          </section>

          <aside className="right-column">
            <section className="panel sensor-panel">
              <div className="section-heading"><h2>Սենսորների տվյալներ</h2><small>Կենդանի մոդել</small></div>
              <div className="sensor-grid">
                <div className="sensor"><span className="sensor-label"><Thermometer size={12} /> Ներսի ջերմաստիճան</span><div className="sensor-value" data-testid="reading-zone-temperature">{zone.temp.toFixed(1)}<small>°C</small></div><div className="sensor-footer">Թիրախ՝ {target.toFixed(1)}°C</div></div>
                <div className="sensor"><span className="sensor-label"><Gauge size={12} /> CO₂ մակարդակ</span><div className="sensor-value" data-testid="reading-co2">{zone.co2}<small>ppm</small></div><div className="sensor-footer">{zone.co2 >= 850 ? 'Բարձր՝ շեմից վեր' : 'Նորմալ միջակայք'}</div></div>
                <div className="sensor"><span className="sensor-label"><Sun size={12} /> Ցերեկային լույս</span><div className="sensor-value" data-testid="reading-daylight">{zone.daylight}<small>%</small></div><div className="sensor-footer">{zone.daylight < 55 ? 'Լույսը բավարար չէ' : 'Բնական լույսը բավարար է'}</div></div>
                <div className="sensor"><span className="sensor-label"><Armchair size={12} /> Ներկայություն</span><div className="sensor-value" style={{ fontSize: 16 }} data-testid="reading-occupancy">{zone.people > 0 ? `${zone.people} մարդ` : 'Դատարկ է'}</div><div className="sensor-footer">Շարժման սենսոր · {zone.people} ներկա</div></div>
              </div>
              <div className="sensor-edit">
                <div className="sensor-edit-head"><label htmlFor="daylight-range">Օրվա լույսի սենսոր</label><b data-testid="text-daylight-value">{zone.daylight}%</b></div>
                <input id="daylight-range" aria-label="Օրվա լույսի մակարդակ" data-testid="input-daylight" type="range" min="0" max="100" value={zone.daylight} onChange={(event) => setDaylight(Number(event.target.value))} />
                <div className="sensor-presence"><span>Ներկայության սենսոր</span><span className="presence-count" data-testid="text-zone-people">{zone.people} մարդ</span></div>
                <div className="sensor-edit-head"><label htmlFor="co2-range">CO₂ սենսոր</label><b>{zone.co2} ppm</b></div>
                <input id="co2-range" aria-label="CO₂ մակարդակ" data-testid="input-co2" type="range" min="400" max="1400" step="10" value={zone.co2} onChange={(event) => updateZone({ co2: Number(event.target.value) }, 'CO₂ սենսորի արժեքը փոխվեց')} />
              </div>
            </section>

            <section className="panel logic-panel">
              <div className="section-heading"><h2>Սենսոր → կանոն → գործողություն</h2><small>Պարզ բացատրություն</small></div>
              <div className="logic-flow">
                <div className="logic-step"><span className="step-number">1</span><p><strong>Սենսոր.</strong> Ներկայության սենսորը հայտնում է՝ {zone.people > 0 ? `${zone.people} մարդ կա` : 'սենյակը դատարկ է'}։ Ջերմաստիճանը {zone.temp.toFixed(1)}°C է, ցերեկային լույսը՝ {zone.daylight}%։</p></div>
                <div className="logic-divider" />
                <div className="logic-step"><span className="step-number">2</span><p><strong>Կանոն.</strong> Մարդու մուտք + ցերեկային լույս &lt; 55%՝ միացնել լույսը։ Երբ վերջին մարդը դուրս է գալիս՝ անջատել լույսը և փոխել ջերմաթիրախը՝ 19°C։ {zone.mode === 'manual' && 'Ձեռքով կլիմայի ռեժիմը վերագրում է ջերմաստիճանի ավտոմատ կարգավորմանը։'}</p></div>
                <div className="logic-divider" />
                <div className="logic-step"><span className="step-number">3</span><p><strong>Գործողություն.</strong> Լույսը {lightingOn ? 'միացված է՝ սենյակում մարդիկ կան, լույսը թույլ է' : zone.people === 0 ? 'անջատված է՝ սենյակը դատարկ է' : 'անջատված է՝ ցերեկային լույսը բավարար է'}։ {zone.mode === 'manual' ? `Ձեռքով ռեժիմում ընտրված է «${hvacArm}» վիճակը։` : zone.people > 0 ? `Ավտոմատ ջերմակարգիչը պահում է հարմարավետության ${zone.target}°C թիրախը։` : 'Ավտոմատ ջերմակարգիչը աստիճանաբար մոտենում է 19°C դատարկ սենյակի թիրախին։'}</p></div>
                <div className="logic-divider" />
                <div className="logic-step"><span className="step-number">4</span><p><strong>Օդափոխություն.</strong> {zone.co2} ppm {zone.co2 >= 850 && zone.people > 0 ? 'է․ CO₂-ի բարձր մակարդակը միացնում է օդափոխությունը։' : 'է․ 850 ppm շեմի դեպքում օդափոխությունը կմիանա, եթե մարդիկ ներկա են։'}</p></div>
              </div>
            </section>

            <section className="panel activity-panel">
              <div className="section-heading"><h2>Գործողությունների հոսք</h2><small>Վերջին իրադարձություններ</small></div>
              <div className="activity-list" aria-live="polite">
                {feed.slice(0, 5).map((item) => <div className="activity-item" key={item.id} data-testid={`activity-item-${item.id}`}><span className="activity-dot" /><p>{item.text}<time>{item.time}</time></p></div>)}
              </div>
            </section>
          </aside>
        </div>

        <section className="simulation-bar" aria-label="Սիմուլյացիայի կառավարում">
          <div className="sim-left"><span className="sim-orb"><Zap size={17} /></span><div><strong>Շենքի սիմուլյացիա</strong><span>{running ? 'Ջերմաստիճանն աստիճանաբար մոտենում է ակտիվ թիրախին' : 'Ժամանակը կանգնած է․ կարող եք փոխել կարգավորումները'}</span></div></div>
          <div className="sim-actions"><button type="button" className="primary" onClick={() => { setRunning((value) => !value); addFeed(running ? 'Սիմուլյացիան դադարեցվեց' : 'Սիմուլյացիան վերսկսվեց'); }} data-testid="button-toggle-simulation">{running ? <Power size={14} /> : <Play size={14} />}{running ? 'Դադարեցնել' : 'Գործարկել'}</button><button type="button" onClick={reset} data-testid="button-reset-simulation"><RotateCcw size={14} /> Վերակայել</button></div>
        </section>
        <p className="disclaimer" data-testid="text-hardware-disclaimer"><AlertCircle size={13} /> Ուսումնական մոդել է․ միացված չէ իրական շենքի սարքավորումներին։ Բոլոր սենսորներն ու գործողությունները միայն սիմուլյացված են։</p>
      </main>
    </div>
  );
}

function Router() {
  return <RoutedErrorBoundary><Switch><Route path="/" component={Home} /><Route component={NotFound} /></Switch></RoutedErrorBoundary>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;
