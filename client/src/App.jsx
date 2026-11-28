import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Search, Map as MapIcon, IndianRupee, Radio, Wifi, WifiOff } from 'lucide-react';
import { DATA_DISCLAIMER, ROUTES } from '@shared/kolkataTransitData.js';
import { MorLogo } from './components/MorLogo.jsx';
import { MorSearchTab } from './components/MorSearchTab.jsx';
import { MorMapTab } from './components/MorMapTab.jsx';
import { MorFareTab } from './components/MorFareTab.jsx';
import { MorRideTab } from './components/MorRideTab.jsx';

const CACHE_KEY = 'mor_kolkata_transit_cache_v1';

export default function App() {
  const [lang, setLang] = useState('en');
  const [activeTab, setActiveTab] = useState('search');
  const [fromId, setFromId] = useState('ultadanga');
  const [toId, setToId] = useState('howrah');
  const [fareRouteId, setFareRouteId] = useState(ROUTES[0].id);
  const [mapRouteId, setMapRouteId] = useState(ROUTES[0].id);
  const [selectedJourney, setSelectedJourney] = useState(null);

  const [connected, setConnected] = useState(false);
  const [activeRides, setActiveRides] = useState([]);
  const [simulatorRunning, setSimulatorRunning] = useState(false);
  const socketRef = useRef(null);

  // Persist lightweight offline transit snapshot for offline lookup readiness
  useEffect(() => {
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ cachedAt: Date.now(), routesCount: ROUTES.length })
      );
    } catch {
      // ignore storage quota issues
    }
  }, []);

  // Connect to Socket.io backend for Mor Ride
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('rides:snapshot', (rides) => {
      if (Array.isArray(rides)) setActiveRides(rides);
    });
    socket.on('demo:status', (status) => {
      setSimulatorRunning(Boolean(status?.running));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleInspectMap = (journey) => {
    setSelectedJourney(journey);
    if (journey?.legs?.[0]?.route?.id) {
      setMapRouteId(journey.legs[0].route.id);
    }
    setActiveTab('map');
  };

  const handleInspectFare = (routeId, fId, tId) => {
    setFareRouteId(routeId);
    setFromId(fId);
    setToId(tId);
    setActiveTab('fare');
  };

  const tabs = [
    { id: 'search', icon: Search, en: 'Mor Search', bn: 'মোড় সার্চ' },
    { id: 'map', icon: MapIcon, en: 'Mor Map', bn: 'মোড় ম্যাপ' },
    { id: 'fare', icon: IndianRupee, en: 'Mor Fare', bn: 'মোড় ভাড়া' },
    { id: 'ride', icon: Radio, en: 'Mor Ride', bn: 'মোড় রাইড' }
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <MorLogo size={42} />
          <div>
            <h1 className="brand-title">
              Mor <span style={{ color: '#facc15' }}>মোড়</span>
            </h1>
            <p className="brand-sub">
              {lang === 'bn'
                ? 'প্রতিটি মোড়ে, সঠিক বাস — কলকাতা বাস গাইড'
                : 'Every mor, the right bus — Kolkata Bus Guide'}
            </p>
          </div>
        </div>

        <div className="topbar-controls">
          <span className={`pill ${connected ? 'pill-live' : 'pill-offline'}`}>
            {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
            {connected
              ? lang === 'bn'
                ? `লাইভ সিঙ্ক (${activeRides.length})`
                : `Live Sync (${activeRides.length})`
              : lang === 'bn'
                ? 'অফলাইন রেডি'
                : 'Offline Ready'}
          </span>

          <button
            type="button"
            className="lang-btn"
            onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
          >
            {lang === 'en' ? 'বাংলা' : 'English'}
          </button>
        </div>
      </header>

      <nav className="tab-bar" aria-label="Mor features">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => {
                if (tab.id !== 'map') setSelectedJourney(null);
                setActiveTab(tab.id);
              }}
            >
              <Icon size={17} />
              <span>{lang === 'bn' ? tab.bn : tab.en}</span>
            </button>
          );
        })}
      </nav>

      <main>
        {activeTab === 'search' && (
          <MorSearchTab
            lang={lang}
            fromId={fromId}
            toId={toId}
            setFromId={setFromId}
            setToId={setToId}
            activeRides={activeRides}
            onInspectMap={handleInspectMap}
            onInspectFare={handleInspectFare}
          />
        )}

        {activeTab === 'map' && (
          <MorMapTab
            lang={lang}
            selectedRouteId={mapRouteId}
            setSelectedRouteId={(id) => {
              setSelectedJourney(null);
              setMapRouteId(id);
            }}
            selectedJourney={selectedJourney}
            activeRides={activeRides}
          />
        )}

        {activeTab === 'fare' && (
          <MorFareTab
            lang={lang}
            routeId={fareRouteId}
            setRouteId={setFareRouteId}
            fromStopId={fromId}
            setFromStopId={setFromId}
            toStopId={toId}
            setToStopId={setToId}
          />
        )}

        {activeTab === 'ride' && (
          <MorRideTab
            lang={lang}
            socket={socketRef.current}
            connected={connected}
            activeRides={activeRides}
            simulatorRunning={simulatorRunning}
          />
        )}
      </main>

      <footer className="disclaimer-banner">
        {lang === 'bn' ? DATA_DISCLAIMER.bn : DATA_DISCLAIMER.en}
      </footer>
    </div>
  );
}
