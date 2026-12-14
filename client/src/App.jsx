import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Search,
  Map as MapIcon,
  IndianRupee,
  Radio,
  Wifi,
  WifiOff,
  LocateFixed,
  UserCheck,
  LogOut,
  Sparkles
} from 'lucide-react';
import { DATA_DISCLAIMER, ROUTES, STOPS } from '@shared/kolkataTransitData.js';
import {
  calculateBearingDeg,
  findNearestStop,
  getStopById,
  haversineKm,
  normalizeQuery,
  searchStops
} from '@shared/router.js';
import { MorLogo } from './components/MorLogo.jsx';
import { MorSearchTab } from './components/MorSearchTab.jsx';
import { MorMapTab } from './components/MorMapTab.jsx';
import { MorFareTab } from './components/MorFareTab.jsx';
import { MorRideTab } from './components/MorRideTab.jsx';
import { MorAssistantTab } from './components/MorAssistantTab.jsx';
import { LiveSurroundingsPanel } from './components/LiveSurroundingsPanel.jsx';
import { flushPendingReports } from './utils/offlineQueue.js';

const CACHE_KEY = 'mor_kolkata_transit_cache_v1';
const COMMUNITY_CACHE_KEY = 'mor_community_reports_v1';
const SESSION_KEY = 'mor_commuter_session_v1';
const MANUAL_LOC_KEY = 'mor_manual_location_v1';

const LANDMARK_COORDS = [
  {
    keys: ['manipal', 'tim college', 'techno india', 'techno', 'iem', 'sector v', 'sector 5'],
    nameEn: 'Manipal / TIM / Techno India (Sector V)',
    nameBn: 'মণিপাল / টিআইএম / টেকনো ইন্ডিয়া (সেক্টর ৫)',
    lat: 22.57585,
    lng: 88.43135,
    stopId: 'wb_techno_india'
  },
  {
    keys: ['uem', 'biswa bangla', 'new town', 'action area'],
    nameEn: 'New Town / Biswa Bangla Gate',
    nameBn: 'নিউ টাউন / বিশ্ব বাংলা গেট',
    lat: 22.5797,
    lng: 88.4596,
    stopId: 'biswa_bangla'
  },
  {
    keys: ['manipal hospital', 'amri', 'salt lake stadium', 'broadway'],
    nameEn: 'Manipal Hospital / Salt Lake',
    nameBn: 'মণিপাল হাসপাতাল / সল্টলেক',
    lat: 22.5679,
    lng: 88.4112,
    stopId: 'karunamoyee'
  },
  {
    keys: ['jadavpur university', 'ju', '8b'],
    nameEn: 'Jadavpur University (8B Bus Stand)',
    nameBn: 'যাদবপুর বিশ্ববিদ্যালয় (৮বি)',
    lat: 22.4989,
    lng: 88.3714,
    stopId: 'jadavpur'
  }
];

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
  const [ridePreset, setRidePreset] = useState(null);

  const [userLocation, setUserLocation] = useState(null);
  const [nearestMor, setNearestMor] = useState(null);
  const [locationStatus, setLocationStatus] = useState('locating');
  const [nearbyTransit, setNearbyTransit] = useState(null);
  const [manualLocationActive, setManualLocationActive] = useState(false);
  const [manualLocationLabel, setManualLocationLabel] = useState('');
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [customLocationInput, setCustomLocationInput] = useState('');
  const [customLocationMsg, setCustomLocationMsg] = useState('');

  const [session, setSession] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [showSignIn, setShowSignIn] = useState(false);
  const [signInName, setSignInName] = useState('');

  const [communityReports, setCommunityReports] = useState(() => {
    try {
      const saved = localStorage.getItem(COMMUNITY_CACHE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const socketRef = useRef(null);
  const watchIdRef = useRef(null);
  const autoAppliedOriginRef = useRef(false);
  const userEditedFromRef = useRef(false);
  const userEditedMapRouteRef = useRef(false);
  const lastNearbyFetchRef = useRef(null);
  const localSimConfigsRef = useRef([]);
  const localSimTimerRef = useRef(null);
  const localRidesMapRef = useRef(new Map());

  useEffect(() => {
    if (!session?.name) return;
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch('/api/auth/me', { credentials: 'include' });
        if (!meRes.ok) return;
        const meData = await meRes.json();
        if (!meData.user && !cancelled) {
          await fetch('/api/auth/signin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ name: session.name })
          });
        }
      } catch {
        // ignore if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.name]);

  const handleSetFromId = useCallback((nextId) => {
    userEditedFromRef.current = true;
    setFromId(nextId);
  }, []);

  const startLocationWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unavailable');
      return;
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setLocationStatus('locating');

    const onPos = (pos) => {
      const { latitude, longitude, accuracy, heading } = pos.coords;
      const acc = Math.round(accuracy || 0);

      setUserLocation((prev) => {
        // Avoid replacing a precise fix with a coarse desktop IP tower fix (>3 km)
        if (prev && !prev.isManual && prev.accuracy > 0 && prev.accuracy <= 1500 && acc > 3000) {
          return prev;
        }
        return {
          lat: latitude,
          lng: longitude,
          accuracy: acc,
          heading: Number.isFinite(heading) ? heading : null,
          updatedAt: Date.now()
        };
      });
      setLocationStatus('live');

      const nearest = findNearestStop(latitude, longitude);
      setNearestMor(nearest);

      if (
        nearest?.stop &&
        nearest.distanceKm <= 55 &&
        !autoAppliedOriginRef.current &&
        !userEditedFromRef.current
      ) {
        autoAppliedOriginRef.current = true;
        setFromId(nearest.stop.id);
        if (!userEditedMapRouteRef.current) {
          const localRoute = ROUTES.find((r) => r.stopIds.includes(nearest.stop.id));
          if (localRoute) setMapRouteId(localRoute.id);
        }
      }
    };

    const onErr = (err) => {
      if (err?.code === 1) {
        setLocationStatus('denied');
      } else {
        setLocationStatus('unavailable');
      }
    };

    // Fresh high-accuracy GPS fix + continuous watch
    navigator.geolocation.getCurrentPosition(onPos, onErr, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000
    });

    watchIdRef.current = navigator.geolocation.watchPosition(onPos, onErr, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 12000
    });
  }, []);

  // On mount: restore pinned custom location if saved, else start automatic GPS watch
  useEffect(() => {
    try {
      const savedManual = localStorage.getItem(MANUAL_LOC_KEY);
      if (savedManual) {
        const parsed = JSON.parse(savedManual);
        if (Number.isFinite(parsed?.lat) && Number.isFinite(parsed?.lng)) {
          const nearest = findNearestStop(parsed.lat, parsed.lng);
          setManualLocationActive(true);
          setManualLocationLabel(parsed.label || '');
          setLocationStatus('live');
          setUserLocation({
            lat: parsed.lat,
            lng: parsed.lng,
            accuracy: 25,
            heading: null,
            updatedAt: Date.now(),
            isManual: true
          });
          setNearestMor(nearest);
          if (parsed.stopId) {
            setFromId(parsed.stopId);
          } else if (nearest?.stop && nearest.distanceKm <= 25) {
            setFromId(nearest.stop.id);
          }
          return undefined;
        }
      }
    } catch {
      // ignore storage issues
    }

    startLocationWatch();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [startLocationWatch]);

  const handleSignInSubmit = async (e) => {
    e.preventDefault();
    const cleanName = signInName.trim() || (lang === 'bn' ? 'কলকাতা যাত্রী' : 'Kolkata Rider');
    let serverUser = null;
    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: cleanName })
      });
      if (res.ok) {
        const data = await res.json();
        serverUser = data.user || null;
      }
    } catch {
      // fallback to local session if offline
    }
    const nextSession = {
      riderId: serverUser?.id || session?.riderId || `rider-${Math.random().toString(36).slice(2, 8)}`,
      name: serverUser?.name || cleanName,
      signedInAt: Date.now()
    };
    setSession(nextSession);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore storage issues
    }
    setShowSignIn(false);
    setSignInName('');
    autoAppliedOriginRef.current = false;
    startLocationWatch();
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/signout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    setSession(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const applyCustomLocation = useCallback(
    async (rawInput) => {
      const text = String(rawInput || '').trim();
      if (!text) return false;

      let targetLat = null;
      let targetLng = null;
      let matchedStop = null;
      let label = text;

      const coordMatch = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (coordMatch) {
        targetLat = Number(coordMatch[1]);
        targetLng = Number(coordMatch[2]);
        matchedStop = findNearestStop(targetLat, targetLng)?.stop || null;
        label = matchedStop ? (lang === 'bn' ? matchedStop.nameBn : matchedStop.nameEn) : text;
      } else {
        const norm = normalizeQuery(text);
        const landmarkHit = LANDMARK_COORDS.find((lm) =>
          lm.keys.some((k) => norm.includes(k))
        );

        const localTop = searchStops(text, 1)[0] || null;
        const topText = localTop
          ? normalizeQuery(`${localTop.nameEn} ${localTop.nameBn} ${(localTop.aliases || []).join(' ')}`)
          : '';
        const isStrongLocal =
          localTop &&
          (topText.includes(norm) || norm.split(' ').some((tok) => tok.length >= 3 && topText.includes(tok)));

        if (landmarkHit) {
          targetLat = landmarkHit.lat;
          targetLng = landmarkHit.lng;
          label = lang === 'bn' ? landmarkHit.nameBn : landmarkHit.nameEn;
          matchedStop = STOPS.find((s) => s.id === landmarkHit.stopId) || null;
        } else if (isStrongLocal) {
          matchedStop = localTop;
          targetLat = localTop.lat;
          targetLng = localTop.lng;
          label = lang === 'bn' ? localTop.nameBn : localTop.nameEn;
        } else {
          // Try backend /api/geocode first, then direct OpenStreetMap Nominatim for GitHub Pages / static builds
          setCustomLocationMsg(
            lang === 'bn' ? `"${text}" পশ্চিমবঙ্গে খোঁজা হচ্ছে...` : `Searching "${text}" across West Bengal...`
          );
          let resolved = false;
          try {
            const resp = await fetch(`/api/geocode?q=${encodeURIComponent(text)}`);
            if (resp.ok) {
              const data = await resp.json();
              if (data?.place) {
                targetLat = data.place.lat;
                targetLng = data.place.lng;
                label = data.place.name || text;
                if (data.place.stopId) {
                  matchedStop = STOPS.find((s) => s.id === data.place.stopId) || null;
                }
                resolved = true;
              }
            }
          } catch {
            // Static host (GitHub Pages) falls through to direct Nominatim below
          }

          if (!resolved) {
            try {
              const params = new URLSearchParams({
                q: `${text}, West Bengal, India`,
                format: 'jsonv2',
                limit: '3',
                countrycodes: 'in',
                viewbox: '85.80,27.35,89.90,21.40',
                bounded: '1'
              });
              const nomResp = await fetch(
                `https://nominatim.openstreetmap.org/search?${params.toString()}`,
                { headers: { Accept: 'application/json' } }
              );
              const rows = nomResp.ok ? await nomResp.json() : [];
              const hit = Array.isArray(rows) ? rows[0] : null;
              if (hit) {
                targetLat = Number(hit.lat);
                targetLng = Number(hit.lon);
                label = hit.display_name?.split(',').slice(0, 2).join(', ') || text;
                resolved = true;
              }
            } catch {
              // Offline fallback message below
            }
          }

          if (!resolved) {
            setCustomLocationMsg(
              lang === 'bn'
                ? `"${text}" পাওয়া যায়নি—নিকটবর্তী মোড় (যেমন Sector V, Ultadanga, Banipur) বা lat, lng লিখুন।`
                : `Could not find "${text}" — try a nearby landmark (e.g. Manipal, Sector V, Ultadanga) or "lat, lng".`
            );
            return false;
          }
        }
      }

      if (!Number.isFinite(targetLat) || !Number.isFinite(targetLng)) {
        setCustomLocationMsg(
          lang === 'bn'
            ? 'সঠিক মোড়ের নাম (যেমন 201 Bus Stand, Banipur, Durgapur) বা lat, lng লিখুন।'
            : 'Enter a valid place in West Bengal (e.g. 201 Bus Stand, Banipur, Durgapur) or "lat, lng".'
        );
        return false;
      }

      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }

      const nearest = findNearestStop(targetLat, targetLng);
      setManualLocationActive(true);
      setManualLocationLabel(label);
      setLocationStatus('live');
      setUserLocation({
        lat: targetLat,
        lng: targetLng,
        accuracy: 25,
        heading: null,
        updatedAt: Date.now(),
        isManual: true
      });
      setNearestMor(nearest);

      const stopToSelect = matchedStop || (nearest && nearest.distanceKm <= 25 ? nearest.stop : null);
      if (stopToSelect) {
        setFromId(stopToSelect.id);
        const localRoute = ROUTES.find((r) => r.stopIds.includes(stopToSelect.id));
        if (localRoute) setMapRouteId(localRoute.id);
      }

      try {
        localStorage.setItem(
          MANUAL_LOC_KEY,
          JSON.stringify({
            lat: targetLat,
            lng: targetLng,
            label,
            stopId: stopToSelect?.id || null
          })
        );
      } catch {
        // ignore storage quota
      }

      setCustomLocationMsg(
        lang === 'bn'
          ? `লোকেশন আপডেট হয়েছে: ${label}`
          : `Location updated to: ${label}`
      );
      setShowLocationEditor(false);
      return true;
    },
    [lang]
  );

  const resetToAutoGps = useCallback(() => {
    try {
      localStorage.removeItem(MANUAL_LOC_KEY);
    } catch {
      // ignore
    }
    setManualLocationActive(false);
    setManualLocationLabel('');
    setCustomLocationMsg('');
    autoAppliedOriginRef.current = false;
    userEditedFromRef.current = false;
    userEditedMapRouteRef.current = false;
    startLocationWatch();
  }, [startLocationWatch]);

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

  useEffect(() => {
    fetch('/api/community')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.reports)) {
          setCommunityReports(data.reports);
          try {
            localStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(data.reports));
          } catch {
            // ignore storage quota
          }
        }
      })
      .catch(() => {
        // Offline fallback uses cached reports
      });

    const syncOfflineQueue = () => {
      flushPendingReports()
        .then(({ synced, latestReports }) => {
          if (synced > 0 && Array.isArray(latestReports)) {
            setCommunityReports(latestReports);
            try {
              localStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(latestReports));
            } catch {
              // ignore storage quota
            }
          }
        })
        .catch(() => {
          // still offline
        });
    };

    syncOfflineQueue();
    window.addEventListener('online', syncOfflineQueue);
    return () => {
      window.removeEventListener('online', syncOfflineQueue);
    };
  }, []);

  // Connect to Socket.io backend for Mor Ride & crowd updates
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (localSimTimerRef.current) {
        clearInterval(localSimTimerRef.current);
        localSimTimerRef.current = null;
      }
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('rides:snapshot', (rides) => {
      if (Array.isArray(rides)) setActiveRides(rides);
    });
    socket.on('demo:status', (status) => {
      setSimulatorRunning(Boolean(status?.running));
    });
    socket.on('community:snapshot', (reports) => {
      if (Array.isArray(reports)) {
        setCommunityReports(reports);
        try {
          localStorage.setItem(COMMUNITY_CACHE_KEY, JSON.stringify(reports));
        } catch {
          // ignore storage quota
        }
      }
    });

    return () => {
      if (localSimTimerRef.current) {
        clearInterval(localSimTimerRef.current);
        localSimTimerRef.current = null;
      }
      socket.disconnect();
    };
  }, []);

  // Refresh surrounding OSM bus stops, nearby Mor routes & live buses when GPS moves (>150m)
  useEffect(() => {
    if (!userLocation) return;

    const buildOfflineNearby = () => {
      const ranked = STOPS.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
        .map((s) => ({
          ...s,
          source: 'mor',
          distanceKm: Number(haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng).toFixed(2))
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm);
      const morStops = ranked.filter((s) => s.distanceKm <= 6);
      const effective =
        morStops.length > 0
          ? morStops
          : ranked[0]?.distanceKm <= 25
            ? ranked.slice(0, 3)
            : [];
      const stopIds = new Set(effective.map((s) => s.id));
      const nearbyRoutes = ROUTES.filter((r) => r.stopIds.some((id) => stopIds.has(id)))
        .map((r) => ({
          id: r.id,
          number: r.number,
          operatorType: r.operatorType,
          nameEn: r.nameEn,
          nameBn: r.nameBn,
          frequencyMins: r.frequencyMins,
          yatriSathiCovered: r.yatriSathiCovered,
          closestStop: effective.find((s) => r.stopIds.includes(s.id)) || null,
          liveCount: activeRides.filter((ride) => ride.routeId === r.id).length
        }))
        .slice(0, 18);
      const nearbyLiveBuses = activeRides
        .map((ride) => ({
          ...ride,
          distanceKm: Number(haversineKm(userLocation.lat, userLocation.lng, ride.lat, ride.lng).toFixed(2))
        }))
        .filter((r) => r.distanceKm <= 12)
        .sort((a, b) => a.distanceKm - b.distanceKm);

      return {
        center: { lat: userLocation.lat, lng: userLocation.lng },
        nearestMorStop: ranked[0] || null,
        morStops,
        osmStops: [],
        osmRouteRefs: [],
        osmSource: 'offline_fallback',
        nearbyRoutes,
        nearbyLiveBuses
      };
    };

    const prev = lastNearbyFetchRef.current;
    const movedKm = prev ? haversineKm(prev.lat, prev.lng, userLocation.lat, userLocation.lng) : 999;
    if (prev && movedKm < 0.15) {
      setNearbyTransit((old) => {
        if (!old) return buildOfflineNearby();
        const nearbyLiveBuses = activeRides
          .map((ride) => ({
            ...ride,
            distanceKm: Number(haversineKm(userLocation.lat, userLocation.lng, ride.lat, ride.lng).toFixed(2))
          }))
          .filter((r) => r.distanceKm <= 12)
          .sort((a, b) => a.distanceKm - b.distanceKm);
        const nearbyRoutes = (old.nearbyRoutes || []).map((nr) => ({
          ...nr,
          liveCount: activeRides.filter((ride) => ride.routeId === nr.id).length
        }));
        return { ...old, nearbyLiveBuses, nearbyRoutes };
      });
      return;
    }

    lastNearbyFetchRef.current = { lat: userLocation.lat, lng: userLocation.lng };
    let active = true;
    fetch(`/api/nearby?lat=${userLocation.lat}&lng=${userLocation.lng}&radiusKm=6`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && !data.error) {
          setNearbyTransit(data);
        } else if (active) {
          setNearbyTransit(buildOfflineNearby());
        }
      })
      .catch(() => {
        if (active) setNearbyTransit(buildOfflineNearby());
      });

    return () => {
      active = false;
    };
  }, [userLocation, activeRides]);

  const syncLocalRidesToState = useCallback(() => {
    setActiveRides(Array.from(localRidesMapRef.current.values()));
  }, []);

  const stopLocalSimulator = useCallback(() => {
    if (localSimTimerRef.current) {
      clearInterval(localSimTimerRef.current);
      localSimTimerRef.current = null;
    }
    localSimConfigsRef.current = [];
    for (const [id, ride] of localRidesMapRef.current.entries()) {
      if (ride.isSimulated) localRidesMapRef.current.delete(id);
    }
    setSimulatorRunning(false);
    syncLocalRidesToState();
  }, [syncLocalRidesToState]);

  const startLocalSimulator = useCallback(
    (customRouteId = null, customDirection = 'UP') => {
      if (localSimConfigsRef.current.length === 0) {
        const preferred = ['215A', 'DN-21', '201', 'AC-2', 'KB-16'];
        const crowds = ['standing', 'seats', 'standing', 'seats', 'packed'];
        const picked = [];
        preferred.forEach((num, idx) => {
          const match = ROUTES.find((r) => r.number === num) || ROUTES[idx];
          if (match && !picked.some((p) => p.routeId === match.id)) {
            picked.push({
              rideId: `sim-${match.id}-${idx % 2 === 0 ? 'up' : 'down'}`,
              routeId: match.id,
              direction: idx % 2 === 0 ? 'UP' : 'DOWN',
              crowd: crowds[idx % crowds.length],
              step: 0,
              progress: 0.2
            });
          }
        });
        localSimConfigsRef.current = picked;
      }

      if (customRouteId) {
        const dir = customDirection === 'DOWN' ? 'DOWN' : 'UP';
        const rideId = `sim-${customRouteId}-${dir.toLowerCase()}`;
        if (!localSimConfigsRef.current.some((c) => c.rideId === rideId)) {
          localSimConfigsRef.current.unshift({
            rideId,
            routeId: customRouteId,
            direction: dir,
            crowd: 'standing',
            step: 0,
            progress: 0.25
          });
        }
      }

      const tick = () => {
        const STEP_KM = (36 / 3600) * 1;
        for (const sim of localSimConfigsRef.current) {
          const route = ROUTES.find((r) => r.id === sim.routeId);
          if (!route || route.stopIds.length < 2) continue;

          let ordered =
            sim.direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
          let fromStop = getStopById(ordered[sim.step]);
          let toStop = getStopById(ordered[sim.step + 1]);
          if (!fromStop || !toStop) continue;

          const segKm = Math.max(
            0.2,
            haversineKm(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng)
          );
          sim.progress += STEP_KM / segKm;

          if (sim.progress >= 1) {
            sim.progress = 0;
            sim.step += 1;
            if (sim.step >= ordered.length - 1) {
              sim.direction = sim.direction === 'UP' ? 'DOWN' : 'UP';
              sim.step = 0;
              ordered =
                sim.direction === 'DOWN' ? [...route.stopIds].reverse() : route.stopIds;
            }
            fromStop = getStopById(ordered[sim.step]);
            toStop = getStopById(ordered[sim.step + 1]);
            if (!fromStop || !toStop) continue;
          }

          const lat = fromStop.lat + (toStop.lat - fromStop.lat) * sim.progress;
          const lng = fromStop.lng + (toStop.lng - fromStop.lng) * sim.progress;
          const bearingDeg = Math.round(
            calculateBearingDeg(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng)
          );
          const nearestStop = sim.progress < 0.5 ? fromStop : toStop;

          localRidesMapRef.current.set(sim.rideId, {
            rideId: sim.rideId,
            routeId: route.id,
            routeNumber: route.number,
            direction: sim.direction,
            lat,
            lng,
            bearingDeg,
            nearestStopId: nearestStop.id,
            nearestStopNameEn: nearestStop.nameEn,
            nearestStopNameBn: nearestStop.nameBn,
            crowd: sim.crowd,
            confirmations: 1,
            isSimulated: true,
            updatedAt: Date.now()
          });
        }
        syncLocalRidesToState();
      };

      tick();
      setSimulatorRunning(true);
      if (!localSimTimerRef.current) {
        localSimTimerRef.current = setInterval(tick, 1000);
      }
    },
    [syncLocalRidesToState]
  );

  const handleLocalRideUpsert = useCallback(
    (payload) => {
      if (!payload?.rideId) return;
      const route = ROUTES.find((r) => r.id === payload.routeId) || ROUTES[0];
      const nearestStop = getStopById(payload.nearestStopId);
      localRidesMapRef.current.set(payload.rideId, {
        rideId: payload.rideId,
        routeId: route.id,
        routeNumber: route.number,
        direction: payload.direction || 'UP',
        lat: payload.lat,
        lng: payload.lng,
        bearingDeg: payload.bearingDeg ?? 0,
        nearestStopId: nearestStop?.id || payload.nearestStopId || '',
        nearestStopNameEn: nearestStop?.nameEn || '',
        nearestStopNameBn: nearestStop?.nameBn || '',
        crowd: payload.crowd || 'standing',
        confirmations: 1,
        isSimulated: false,
        updatedAt: Date.now()
      });
      syncLocalRidesToState();
    },
    [syncLocalRidesToState]
  );

  const handleLocalRideRemove = useCallback(
    (rideId) => {
      if (rideId && localRidesMapRef.current.has(rideId)) {
        localRidesMapRef.current.delete(rideId);
        syncLocalRidesToState();
      }
    },
    [syncLocalRidesToState]
  );

  const handleToggleSimulator = () => {
    if (socketRef.current && connected) {
      socketRef.current.emit('demo:toggle', { enabled: !simulatorRunning });
    } else if (simulatorRunning) {
      stopLocalSimulator();
    } else {
      startLocalSimulator();
    }
  };

  const handleSimulateRoute = (routeId, direction = 'UP') => {
    if (socketRef.current && connected) {
      socketRef.current.emit('demo:route', { routeId, direction });
    } else {
      startLocalSimulator(routeId, direction);
    }
  };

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
    { id: 'ride', icon: Radio, en: 'Mor Ride', bn: 'মোড় রাইড' },
    { id: 'assistant', icon: Sparkles, en: 'Mor AI', bn: 'মোড় এআই' }
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <MorLogo size={42} />
          <div>
            <h1 className="brand-title">
              Mor <span style={{ color: '#c2410c' }}>মোড়</span>
            </h1>
            <p className="brand-sub">
              {lang === 'bn'
                ? 'প্রতিটি মোড়ে, সঠিক বাস — কলকাতা বাস গাইড'
                : 'Every mor, the right bus — Kolkata Bus Guide'}
            </p>
          </div>
        </div>

        <div className="topbar-controls">
          <button
            type="button"
            className={`pill ${locationStatus === 'live' ? 'pill-live' : 'pill-offline'}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setShowLocationEditor((prev) => !prev)}
            title={lang === 'bn' ? 'লোকেশন দেখুন বা পরিবর্তন করুন' : 'View or enter custom live location'}
          >
            <LocateFixed size={13} />
            {locationStatus === 'live'
              ? manualLocationActive && manualLocationLabel
                ? `${lang === 'bn' ? 'সেট:' : 'Set:'} ${manualLocationLabel}`
                : nearestMor?.stop
                  ? lang === 'bn'
                    ? `কাছে: ${nearestMor.stop.nameBn} (${nearestMor.distanceKm} কিমি)`
                    : `GPS: ${nearestMor.stop.nameEn} (${nearestMor.distanceKm} km)`
                  : lang === 'bn'
                    ? 'লাইভ GPS চালু'
                    : 'Live GPS On'
              : locationStatus === 'locating'
                ? lang === 'bn'
                  ? 'লোকেশন খোঁজা হচ্ছে...'
                  : 'Locating GPS...'
                : lang === 'bn'
                  ? 'লোকেশন সেট / চালু'
                  : 'Set / Enable GPS'}
          </button>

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

          {session ? (
            <button
              type="button"
              className="lang-btn"
              onClick={handleSignOut}
              title={lang === 'bn' ? 'সাইন আউট' : 'Sign out'}
            >
              <UserCheck size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              {session.name} <LogOut size={12} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
            </button>
          ) : (
            <button
              type="button"
              className="lang-btn"
              style={{ background: '#c2410c', color: '#fff', borderColor: '#c2410c' }}
              onClick={() => setShowSignIn((prev) => !prev)}
            >
              {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
            </button>
          )}

          <button
            type="button"
            className="lang-btn"
            onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
          >
            {lang === 'en' ? 'বাংলা' : 'English'}
          </button>
        </div>
      </header>

      {showLocationEditor && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyCustomLocation(customLocationInput);
          }}
          className="card"
          style={{
            marginTop: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap'
          }}
        >
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
            {lang === 'bn'
              ? 'নিজের লোকেশন লিখুন (যেমন 201 Bus Stand, Banipur, Durgapur):'
              : 'Update location (e.g. 201 Bus Stand, Banipur, Durgapur, or "lat, lng"):'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="text-input"
              style={{ width: 240 }}
              value={customLocationInput}
              onChange={(e) => setCustomLocationInput(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: Banipur বা বাণীপুর...' : 'e.g. Banipur, Ultadanga...'}
            />
            <button type="submit" className="btn-primary">
              {lang === 'bn' ? 'এন্টার' : 'Enter'}
            </button>
            <button type="button" className="btn-ghost" onClick={resetToAutoGps}>
              {lang === 'bn' ? 'অটো GPS' : 'Use Auto GPS'}
            </button>
          </div>
          {customLocationMsg && (
            <div style={{ width: '100%', fontSize: '0.8rem', fontWeight: 600, color: '#0369a1' }}>
              {customLocationMsg}
            </div>
          )}
        </form>
      )}

      {showSignIn && !session && (
        <form
          onSubmit={handleSignInSubmit}
          className="card"
          style={{
            marginTop: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap'
          }}
        >
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
            {lang === 'bn'
              ? 'সাইন ইন করলে স্বয়ংক্রিয় লাইভ লোকেশন, কাছের মোড় এবং Mor Ride সিঙ্ক চালু থাকবে:'
              : 'Sign in to keep automatic live GPS, nearest mor detection & Mor Ride synced:'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="text-input"
              style={{ width: 210 }}
              value={signInName}
              onChange={(e) => setSignInName(e.target.value)}
              placeholder={lang === 'bn' ? 'আপনার নাম (ঐচ্ছিক)...' : 'Your name (optional)...'}
            />
            <button type="submit" className="btn-primary">
              <LocateFixed size={15} />
              {lang === 'bn' ? 'সাইন ইন ও GPS চালু' : 'Sign In & Start Live GPS'}
            </button>
          </div>
        </form>
      )}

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

      <div className="workspace-grid">
        <main>
          {activeTab === 'search' && (
            <MorSearchTab
              lang={lang}
              fromId={fromId}
              toId={toId}
              setFromId={handleSetFromId}
              setToId={setToId}
              activeRides={activeRides}
              communityReports={communityReports}
              userLocation={userLocation}
              nearestMor={nearestMor}
              locationStatus={locationStatus}
              onRequestLocation={startLocationWatch}
              onInspectMap={handleInspectMap}
              onInspectFare={handleInspectFare}
              session={session}
              onOpenAssistant={() => setActiveTab('assistant')}
            />
          )}

          {activeTab === 'map' && (
            <MorMapTab
              lang={lang}
              selectedRouteId={mapRouteId}
              setSelectedRouteId={(id) => {
                userEditedMapRouteRef.current = true;
                setSelectedJourney(null);
                setMapRouteId(id);
              }}
              selectedJourney={selectedJourney}
              activeRides={activeRides}
              userLocation={userLocation}
              nearestMor={nearestMor}
              nearbyTransit={nearbyTransit}
              simulatorRunning={simulatorRunning}
              connected={connected}
              onToggleSimulator={handleToggleSimulator}
              onSimulateRoute={handleSimulateRoute}
              onShareBus={(routeId, direction) => {
                setRidePreset({ routeId, direction: direction || 'UP' });
                setActiveTab('ride');
              }}
              onSelectOrigin={(stopId) => {
                handleSetFromId(stopId);
                setActiveTab('search');
              }}
            />
          )}

          {activeTab === 'fare' && (
            <MorFareTab
              lang={lang}
              routeId={fareRouteId}
              setRouteId={setFareRouteId}
              fromStopId={fromId}
              setFromStopId={handleSetFromId}
              toStopId={toId}
              setToStopId={setToId}
              communityReports={communityReports}
              setCommunityReports={setCommunityReports}
            />
          )}

          {activeTab === 'ride' && (
            <MorRideTab
              lang={lang}
              socket={socketRef.current}
              connected={connected}
              activeRides={activeRides}
              simulatorRunning={simulatorRunning}
              onToggleSimulator={handleToggleSimulator}
              onLocalRideUpsert={handleLocalRideUpsert}
              onLocalRideRemove={handleLocalRideRemove}
              userLocation={userLocation}
              nearestMor={nearestMor}
              locationStatus={locationStatus}
              onRequestLocation={startLocationWatch}
              session={session}
              preselectedRouteId={ridePreset?.routeId}
              preselectedDirection={ridePreset?.direction}
            />
          )}

          {activeTab === 'assistant' && (
            <MorAssistantTab
              lang={lang}
              session={session}
              onOpenSignIn={() => setShowSignIn(true)}
            />
          )}
        </main>

        <LiveSurroundingsPanel
          lang={lang}
          userLocation={userLocation}
          nearestMor={nearestMor}
          locationStatus={locationStatus}
          manualLocationActive={manualLocationActive}
          manualLocationLabel={manualLocationLabel}
          nearbyTransit={nearbyTransit}
          activeRides={activeRides}
          simulatorRunning={simulatorRunning}
          onToggleSimulator={handleToggleSimulator}
          onOpenLocationEditor={() => setShowLocationEditor((prev) => !prev)}
          onResetAutoGps={resetToAutoGps}
          onTrackRoute={(routeId) => {
            userEditedMapRouteRef.current = true;
            setSelectedJourney(null);
            setMapRouteId(routeId);
            setActiveTab('map');
          }}
          onSetOrigin={(stopId) => {
            handleSetFromId(stopId);
            setActiveTab('search');
          }}
        />
      </div>

      <footer className="disclaimer-banner">
        {lang === 'bn' ? DATA_DISCLAIMER.bn : DATA_DISCLAIMER.en}
      </footer>
    </div>
  );
}
