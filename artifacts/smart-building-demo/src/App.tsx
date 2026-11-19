import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';
import {
  Activity, AlertCircle, Armchair, ArrowDown, ArrowUp, Clock3, CloudSun,
  Fan, Gauge, Lightbulb, Play, Power, RotateCcw, Snowflake, Sun, Thermometer,
  Wind, Zap,
} from 'lucide-react';

type Zone = {
  id: string;
  name: string;
  type: string;
  temp: number;
  target: number;
  occupied: boolean;
  co2: number;
  daylight: number;
  mode: 'auto' | 'manual';
  manual: 'heat' | 'cool' | 'off';
};

type FeedItem = { id: number; text: string; time: string };

const initialZones: Zone[] = [
  { id: 'lobby', name: 'Մուտքի սրահ', type: 'Ընդհանուր գոտի', temp: 21.4, target: 22, occupied: true, co2: 684, daylight: 42, mode: 'auto', manual: 'off' },
  { id: 'studio', name: 'Ուսումնական սենյակ', type: 'Արևելյան թև · 2-րդ հարկ', temp: 19.8, target: 21, occupied: true, co2: 912, daylight: 68, mode: 'auto', manual: 'off' },
  { id: 'meeting', name: 'Հանդիպումների սենյակ', type: 'Արևմտյան թև · 1-ին հարկ', temp: 23.1, target: 22, occupied: false, co2: 548, daylight: 24, mode: 'auto', manual: 'off' },
  { id: 'library', name: 'Ընթերցասրահ', type: 'Հյուսիսային թև · 3-րդ հարկ', temp: 20.6, target: 21, occupied: true, co2: 736, daylight: 78, mode: 'auto', manual: 'off' },
];
const outdoorTemp = 13.6;
const queryClient = new QueryClient();

function Home() {
  const [zones, setZones] = useState<Zone[]>(initialZones);
  const [selectedId, setSelectedId] = useState('studio');
  const [running, setRunning] = useState(true);
  const [feed, setFeed] = useState<FeedItem[]>([
    { id: 3, text: 'CO₂-ի շեմը գերազանցվել է․ օդափոխությունը միացված է', time: 'Հիմա' },
    { id: 2, text: 'Ուսումնական սենյակում ներկայություն է հայտնաբերվել', time: '1 րոպե առաջ' },
    { id: 1, text: 'Սիմուլյացիան պատրաստ է․ համակարգը աշխատում է ավտոմատ ռեժիմով', time: '2 րոպե առաջ' },
  ]);
  const [clock, setClock] = useState(0);
  const zone = zones.find((item) => item.id === selectedId) ?? zones[0];

  const updateZone = (patch: Partial<Zone>, message?: string) => {
    setZones((current) => current.map((item) => item.id === selectedId ? { ...item, ...patch } : item));
    if (message) addFeed(message);
  };
  const addFeed = (text: string) => {
    const now = new Date();
    setFeed((items) => [{ id: now.getTime() + Math.random(), text, time: 'Հիմա' }, ...items].slice(0, 5));
  };
  const hvacState = useMemo(() => {
    if (zone.mode === 'manual') return zone.manual;
    if (zone.temp < zone.target - 0.25) return 'heat';
    if (zone.temp > zone.target + 0.25) return 'cool';
    return 'off';
  }, [zone]);
  const lightingOn = zone.occupied && zone.daylight < 55;
  const ventilationOn = zone.occupied && zone.co2 >= 850;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setZones((current) => current.map((item) => {
        const active = item.mode === 'manual' ? item.manual : item.temp < item.target - .25 ? 'heat' : item.temp > item.target + .25 ? 'cool' : 'off';
        const drift = (outdoorTemp - item.temp) * .008;
        const adjustment = active === 'heat' ? .12 : active === 'cool' ? -.12 : 0;
        const next = Math.max(16, Math.min(29, item.temp + adjustment + drift));
        return { ...item, temp: Number(next.toFixed(1)) };
      }));
      setClock((value) => value + 1);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [running]);

  const setMode = (mode: 'auto' | 'manual') => {
    updateZone({ mode }, mode === 'auto' ? 'Կարգավորիչը վերադարձավ ավտոմատ ռեժիմի' : 'Ձեռքով կառավարումը միացված է');
  };
  const setManual = (manual: Zone['manual']) => {
    updateZone({ manual }, `Ձեռքով ընտրվեց ${manual === 'heat' ? 'տաքացումը' : manual === 'cool' ? 'հովացումը' : 'անջատված վիճակը'}`);
  };
  const reset = () => {
    setZones(initialZones.map((item) => ({ ...item })));
    setSelectedId('studio');
    setRunning(false);
    setClock(0);
    setFeed([{ id: Date.now(), text: 'Սիմուլյացիան վերադարձվեց սկզբնական արժեքներին', time: 'Հիմա' }]);
  };
  const currentMinutes = String(9 + Math.floor(clock / 30)).padStart(2, '0');
  const currentSeconds = String((clock * 2) % 60).padStart(2, '0');
  const hvacArm = hvacState === 'heat' ? 'Տաքացնում է' : hvacState === 'cool' ? 'Հովացնում է' : 'Սպասման ռեժիմ';
  const difference = zone.target - zone.temp;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Activity size={20} strokeWidth={2.4} /></span><span>Խելացի շենքի լաբորատորիա</span></div>
        <div className="topbar-right"><span className="top-time"><Clock3 size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} /> Սիմուլյացիայի ժամանակը՝ {currentMinutes}:{currentSeconds}</span><span className="demo-pill">ՈՒՍՈՒՄՆԱԿԱՆ ՍԻՄՈՒԼՅԱՑԻԱ</span></div>
      </header>

      <main className="main-wrap">
        <section className="intro">
          <div><div className="eyebrow">ՎԻՐՏՈՒԱԼ ՇԵՆՔ · ՈՒՍՈՒՄՆԱԿԱՆ ԼԱԲ</div><h1>Տեսեք՝ ինչպես է<br className="mobile-break" /> շենքը արձագանքում։</h1><p>Փոխեք սենսորների արժեքները, դիտարկեք կանոնները և հետևեք սարքավորումների արձագանքին։</p></div>
          <div className="weather-chip"><span className="weather-icon"><CloudSun size={22} /></span><div><strong>{outdoorTemp.toFixed(1)}°C</strong><span>Դրսի ջերմաստիճան · կայուն</span></div></div>
        </section>

        <div className="dashboard-grid">
          <aside className="panel zone-panel">
            <div className="section-heading"><h2>Շենքի գոտիները</h2><small>04 գոտի</small></div>
            <div className="zone-list" role="list" aria-label="Շենքի գոտիներ">
              {zones.map((item, index) => (
                <button key={item.id} type="button" className={`zone-button ${selectedId === item.id ? 'active' : ''}`} onClick={() => setSelectedId(item.id)} aria-pressed={selectedId === item.id} data-testid={`select-zone-${item.id}`}>
                  <span className="zone-icon">{index === 0 ? <Activity size={17} /> : index === 1 ? <Armchair size={17} /> : index === 2 ? <Wind size={17} /> : <Lightbulb size={17} />}</span>
                  <span className="zone-meta"><strong>{item.name}</strong><span>{item.occupied ? 'Ներկա են մարդիկ' : 'Դատարկ է'}</span></span>
                  <span className="zone-temp">{item.temp.toFixed(1)}°</span>
                </button>
              ))}
            </div>
            <div className="zone-summary"><span>Ընդհանուր գոտիներ</span><strong>{zones.filter((item) => item.occupied).length} / {zones.length} ակտիվ</strong></div>
          </aside>

          <section className="center-column" aria-label="Ընտրված գոտու կառավարում">
            <article className="room-card" data-testid="card-selected-zone">
              <div className="room-card-top"><div><div className="eyebrow" style={{ color: '#52796a' }}>ԸՆՏՐՎԱԾ ԳՈՏԻ</div><h2>{zone.name}</h2><span className="sub">{zone.type}</span></div><span className="live-pill"><span className={running ? 'live-dot pulse' : 'live-dot'} />{running ? 'ՍԻՄՈՒԼՅԱՑԻԱՆ ԳՈՐԾՈՒՄ Է' : 'ԴԱԴԱՐԵՑՎԱԾ Է'}</span></div>
              <div className="temp-readout"><span className="temp-big" data-testid="reading-current-temperature">{zone.temp.toFixed(1)}</span><span className="temp-unit">°C</span></div>
              <div className="temp-target">Թիրախային ջերմաստիճան <b data-testid="reading-target-temperature">{zone.target.toFixed(1)}°</b></div>
              <div className="room-illustration" aria-hidden="true"><div className="window" /><div className="plant" /><div className="room-floor" /></div>
            </article>

            <div className="controller-row">
              <section className="panel control-card">
                <div className="control-head"><div className="control-label"><span className="iconbox"><Thermometer size={16} /></span><div><h3>Ջերմաստիճանի թիրախ</h3><p className="control-sub">Փոխեք ցանկալի հարմարավետությունը</p></div></div></div>
                <div className="range-line"><span>Սահմանված արժեք</span><strong data-testid="text-target-setting">{zone.target.toFixed(1)}°C</strong></div>
                <input aria-label="Ջերմաստիճանի թիրախ" data-testid="input-temperature-target" type="range" min="18" max="26" step=".5" value={zone.target} onChange={(event) => updateZone({ target: Number(event.target.value) }, 'Թիրախային ջերմաստիճանը փոխվեց')} />
                <div className="range-caption"><span>18°C · զով</span><span>26°C · տաք</span></div>
              </section>

              <section className="panel control-card">
                <div className="control-head"><div className="control-label"><span className="iconbox"><Fan size={16} /></span><div><h3>Կլիմայի կառավարում</h3><p className="control-sub">{hvacArm} · {zone.mode === 'auto' ? 'կարգավորիչ' : 'ձեռքով'}</p></div></div></div>
                <div className="mode-segment" aria-label="Կլիմայի կառավարման ռեժիմ">
                  <button type="button" className={zone.mode === 'auto' ? 'selected' : ''} onClick={() => setMode('auto')} aria-pressed={zone.mode === 'auto'} data-testid="button-hvac-auto">Ավտոմատ</button>
                  <button type="button" className={zone.mode === 'manual' ? 'selected' : ''} onClick={() => setMode('manual')} aria-pressed={zone.mode === 'manual'} data-testid="button-hvac-manual">Ձեռքով</button>
                </div>
                {zone.mode === 'auto' ? <div className="manual-controls"><span>Տարբերություն թիրախից <b style={{ color: '#315f58' }}>{difference > 0 ? '+' : ''}{difference.toFixed(1)}°</b></span><span className="action-buttons"><button type="button" className="active" aria-label="Ավտոմատ կառավարման կարգավիճակ" data-testid="status-auto-hvac">{hvacState === 'heat' ? <ArrowUp size={13} /> : hvacState === 'cool' ? <ArrowDown size={13} /> : <Power size={13} />}{hvacState === 'heat' ? ' Տաքացում' : hvacState === 'cool' ? ' Հովացում' : ' Սպասում'}</button></span></div> :
                  <div className="manual-controls"><span>Ընտրեք սարքի վիճակը</span><span className="action-buttons">
                    <button type="button" className={zone.manual === 'heat' ? 'active' : ''} onClick={() => setManual('heat')} aria-pressed={zone.manual === 'heat'} data-testid="button-hvac-heat"><ArrowUp size={12} /> Տաք</button>
                    <button type="button" className={zone.manual === 'cool' ? 'active' : ''} onClick={() => setManual('cool')} aria-pressed={zone.manual === 'cool'} data-testid="button-hvac-cool"><Snowflake size={12} /> Սառը</button>
                    <button type="button" className={zone.manual === 'off' ? 'active' : ''} onClick={() => setManual('off')} aria-pressed={zone.manual === 'off'} data-testid="button-hvac-off"><Power size={12} /> Անջատել</button>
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
                <div className="sensor"><span className="sensor-label"><Thermometer size={12} /> Ներսի ջերմաստիճան</span><div className="sensor-value" data-testid="reading-zone-temperature">{zone.temp.toFixed(1)}<small>°C</small></div><div className="sensor-footer">Թիրախ՝ {zone.target.toFixed(1)}°C</div></div>
                <div className="sensor"><span className="sensor-label"><Gauge size={12} /> CO₂ մակարդակ</span><div className="sensor-value" data-testid="reading-co2">{zone.co2}<small>ppm</small></div><div className="sensor-footer">{zone.co2 >= 850 ? 'Բարձր՝ շեմից վեր' : 'Նորմալ միջակայք'}</div></div>
                <div className="sensor"><span className="sensor-label"><Sun size={12} /> Ցերեկային լույս</span><div className="sensor-value" data-testid="reading-daylight">{zone.daylight}<small>%</small></div><div className="sensor-footer">{zone.daylight < 55 ? 'Լույսը բավարար չէ' : 'Բնական լույսը բավարար է'}</div></div>
                <div className="sensor"><span className="sensor-label"><Armchair size={12} /> Ներկայություն</span><div className="sensor-value" style={{ fontSize: 17 }} data-testid="reading-occupancy">{zone.occupied ? 'Մարդիկ կան' : 'Դատարկ է'}</div><div className="sensor-footer">Շարժման սենսոր</div></div>
              </div>
              <div className="sensor-edit">
                <div className="sensor-edit-head"><label htmlFor="daylight-range">Օրվա լույսի սենսոր</label><b>{zone.daylight}%</b></div>
                <input id="daylight-range" aria-label="Օրվա լույսի մակարդակ" data-testid="input-daylight" type="range" min="0" max="100" value={zone.daylight} onChange={(event) => updateZone({ daylight: Number(event.target.value) }, 'Օրվա լույսի սենսորի արժեքը փոխվեց')} />
                <button type="button" className="presence-switch" role="switch" aria-checked={zone.occupied} onClick={() => updateZone({ occupied: !zone.occupied }, zone.occupied ? 'Ներկայության սենսորը ցույց է տալիս՝ գոտին դատարկ է' : 'Ներկայության սենսորը հայտնաբերեց մարդկանց')} data-testid="toggle-occupancy">
                  <span>Ներկայություն այս գոտում</span><span className="switch-track"><span className="switch-knob" /></span>
                </button>
                <div className="sensor-edit-head" style={{ marginTop: 12 }}><label htmlFor="co2-range">CO₂ սենսոր</label><b>{zone.co2} ppm</b></div>
                <input id="co2-range" aria-label="CO₂ մակարդակ" data-testid="input-co2" type="range" min="400" max="1400" step="10" value={zone.co2} onChange={(event) => updateZone({ co2: Number(event.target.value) }, 'CO₂ սենսորի արժեքը փոխվեց')} />
              </div>
            </section>

            <section className="panel logic-panel">
              <div className="section-heading"><h2>Ինչո՞ւ է համակարգը գործում</h2><small>Պատճառ → գործողություն</small></div>
              <div className="logic-flow">
                <div className="logic-step"><span className="step-number">1</span><p><strong>Սենսոր.</strong> {zone.temp.toFixed(1)}°C է՝ {zone.target.toFixed(1)}°C թիրախի համեմատ։ {zone.occupied ? 'Մարդիկ ներկա են։' : 'Գոտին դատարկ է։'}</p></div>
                <div className="logic-divider" />
                <div className="logic-step"><span className="step-number">2</span><p><strong>Կանոն.</strong> {zone.mode === 'auto' ? `Եթե ջերմաստիճանը թիրախից ցածր է՝ տաքացնել, բարձր է՝ հովացնել։ CO₂ ≥ 850 ppm-ի դեպքում օդափոխել։` : 'Կլիմայի վիճակը ընտրվում է ձեռքով։ Լույսի և օդի կանոնները մնում են ավտոմատ։'}</p></div>
                <div className="logic-divider" />
                <div className="logic-step"><span className="step-number">3</span><p><strong>Գործողություն.</strong> Կլիման՝ {hvacArm.toLowerCase()}։ Լուսավորությունը {zone.occupied ? (lightingOn ? 'միացված է՝ քիչ ցերեկային լույսի պատճառով' : 'անջատված է՝ բավարար ցերեկային լույսի պատճառով') : 'անջատված է՝ ներկայություն չկա'}։ Օդափոխությունը {ventilationOn ? 'միացված է՝ բարձր CO₂-ի պատճառով' : 'սպասման մեջ է'}։</p></div>
              </div>
            </section>

            <section className="panel activity-panel">
              <div className="section-heading"><h2>Գործողությունների հոսք</h2><small>Վերջին իրադարձություններ</small></div>
              <div className="activity-list" aria-live="polite">
                {feed.slice(0, 3).map((item) => <div className="activity-item" key={item.id} data-testid={`activity-item-${item.id}`}><span className="activity-dot" /><p>{item.text}<time>{item.time}</time></p></div>)}
              </div>
            </section>
          </aside>
        </div>

        <section className="simulation-bar" aria-label="Սիմուլյացիայի կառավարում">
          <div className="sim-left"><span className="sim-orb"><Zap size={17} /></span><div><strong>Շենքի սիմուլյացիա</strong><span>{running ? 'Ջերմաստիճանը աստիճանաբար մոտենում է թիրախին' : 'Ժամանակը կանգնած է․ կարող եք փոխել կարգավորումները'}</span></div></div>
          <div className="sim-actions"><button type="button" className="primary" onClick={() => { setRunning((value) => !value); addFeed(running ? 'Սիմուլյացիան դադարեցվեց' : 'Սիմուլյացիան վերսկսվեց'); }} data-testid="button-toggle-simulation">{running ? <Power size={14} /> : <Play size={14} />}{running ? 'Դադարեցնել' : 'Գործարկել'}</button><button type="button" onClick={reset} data-testid="button-reset-simulation"><RotateCcw size={14} /> Վերակայել</button></div>
        </section>
        <p className="disclaimer"><AlertCircle size={13} /> Բոլոր արժեքները մոդելավորված են ցուցադրական նպատակներով․ համակարգը միացված չէ իրական շենքի կամ սարքավորումների։</p>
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
