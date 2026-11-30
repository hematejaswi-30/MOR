import catalog from './wbTransitCatalog.json' with { type: 'json' };

export const DATA_DISCLAIMER = {
  en: `Kolkata & West Bengal dataset (${catalog.stopsCount} stops across ${Object.keys(catalog.zones || {}).length} zones, ${catalog.routesCount} routes). Curated & Kolbusopedia/OSM-merged; fares & hints are crowd-verifiable.`,
  bn: `কলকাতা ও পশ্চিমবঙ্গ ডেটাসেট (${Object.keys(catalog.zones || {}).length}টি জোন, ${catalog.stopsCount}টি স্টপ, ${catalog.routesCount}টি রুট)। ভাড়া ও ওঠার স্থান যাত্রীদের দ্বারা যাচাইযোগ্য।`
};

export const STOPS = catalog.stops;
export const ROUTES = catalog.routes;
export const ZONES = catalog.zones || {};
