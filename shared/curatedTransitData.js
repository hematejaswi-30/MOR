/**
 * Starter dataset for Mor (মোড়) — 30 major Kolkata intersections (mores)
 * and 14 iconic private, minibus, and state bus corridors.
 *
 * NOTE: Coordinates, stage counts, and typical ground fares are curated starter
 * samples for the hackathon prototype and should be field-verified before launch.
 */

export const DATA_DISCLAIMER = {
  en: 'Starter dataset (14 major corridors). Official vs. typical ground fares and boarding hints should be field-verified.',
  bn: 'প্রাথমিক ডেটাসেট (১৪টি প্রধান রুট)। সরকারি ও প্রচলিত ভাড়া এবং ওঠার স্থান মাঠে যাচাইযোগ্য।'
};

export const CURATED_STOPS = [
  {
    id: 'howrah',
    nameEn: 'Howrah Station',
    nameBn: 'হাওড়া স্টেশন',
    area: 'Howrah',
    lat: 22.5839,
    lng: 88.3426,
    aliases: ['howrah', 'hwh', 'হাওড়া', 'howrah maidan', 'rail station']
  },
  {
    id: 'bbd_bag',
    nameEn: 'B.B.D. Bag (Dalhousie)',
    nameBn: 'বিবাদী বাগ (ডালহৌসি)',
    area: 'Central',
    lat: 22.5715,
    lng: 88.3484,
    aliases: ['bbd bag', 'dalhousie', 'writers', 'ডালহৌসি', 'বিবাদী বাগ', 'lal dighi']
  },
  {
    id: 'esplanade',
    nameEn: 'Esplanade (Dharmatala)',
    nameBn: 'ধর্মতলা (এসপ্ল্যানেড)',
    area: 'Central',
    lat: 22.5648,
    lng: 88.3517,
    aliases: ['esplanade', 'dharmatala', 'ধর্মতলা', 'এসপ্ল্যানেড', 'curzon park']
  },
  {
    id: 'sealdah',
    nameEn: 'Sealdah Station',
    nameBn: 'শিয়ালদহ স্টেশন',
    area: 'Central',
    lat: 22.5675,
    lng: 88.3712,
    aliases: ['sealdah', 'শিয়ালদহ', 'nrs', 'big bazaar sealdah']
  },
  {
    id: 'college_street',
    nameEn: 'College Street',
    nameBn: 'কলেজ স্ট্রিট',
    area: 'North-Central',
    lat: 22.5746,
    lng: 88.3635,
    aliases: ['college street', 'boipara', 'presidency', 'calcutta university', 'কলেজ স্ট্রিট', 'বইপাড়া']
  },
  {
    id: 'mg_road',
    nameEn: 'M.G. Road Crossing',
    nameBn: 'এম.জি. রোড মোড়',
    area: 'North-Central',
    lat: 22.5801,
    lng: 88.3632,
    aliases: ['mg road', 'mahatma gandhi road', 'burrabazar', 'এমজি রোড']
  },
  {
    id: 'shyambazar',
    nameEn: 'Shyambazar 5-Point More',
    nameBn: 'শ্যামবাজার পাঁচ মাথার মোড়',
    area: 'North',
    lat: 22.6015,
    lng: 88.3735,
    aliases: ['shyambazar', '5 point', 'five point', 'panch matha', 'শ্যামবাজার', 'পাঁচ মাথার মোড়']
  },
  {
    id: 'dunlop',
    nameEn: 'Dunlop More',
    nameBn: 'ডানলপ মোড়',
    area: 'North',
    lat: 22.6524,
    lng: 88.3774,
    aliases: ['dunlop', 'ডানলপ', 'baranagar', 'bt road']
  },
  {
    id: 'nimta_201',
    nameEn: '201 Bus Stand (Nimta / Belghoria)',
    nameBn: '২০১ বাস স্ট্যান্ড (নিমতা / বেলঘড়িয়া)',
    area: 'North 24 Pgs',
    lat: 22.6599,
    lng: 88.4126,
    aliases: ['201 bus stand', '201 stand', 'nimta', 'belghoria', 'mb road', '২০১ বাস স্ট্যান্ড', 'নিমতা', 'বেলঘড়িয়া']
  },
  {
    id: 'ultadanga',
    nameEn: 'Ultadanga (Hudco More)',
    nameBn: 'উল্টোডাঙা (হুদকো মোড়)',
    area: 'North-East',
    lat: 22.5936,
    lng: 88.3899,
    aliases: ['ultadanga', 'hudco', 'bidhannagar station', 'উল্টোডাঙা', 'হুদকো', 'বিধাননগর']
  },
  {
    id: 'laketown',
    nameEn: 'Laketown Clock Tower',
    nameBn: 'লেকটাউন মোড়',
    area: 'North-East',
    lat: 22.6042,
    lng: 88.4036,
    aliases: ['laketown', 'lake town', 'লেকটাউন', 'bangur']
  },
  {
    id: 'nagerbazar',
    nameEn: 'Nagerbazar More',
    nameBn: 'নাগেরবাজার মোড়',
    area: 'North-East',
    lat: 22.6203,
    lng: 88.4143,
    aliases: ['nagerbazar', 'dum dum', 'নাগেরবাজার', 'দমদম']
  },
  {
    id: 'airport',
    nameEn: 'Airport Gate 1',
    nameBn: 'এয়ারপোর্ট ১ নং গেট',
    area: 'North-East',
    lat: 22.6442,
    lng: 88.4316,
    aliases: ['airport', 'gate 1', 'netaji subhas airport', 'এয়ারপোর্ট', 'বিমানবন্দর']
  },
  {
    id: 'kankurgachi',
    nameEn: 'Kankurgachi More',
    nameBn: 'কাঁকুড়গাছি মোড়',
    area: 'East',
    lat: 22.5787,
    lng: 88.3931,
    aliases: ['kankurgachi', 'কাঁকুড়গাছি', 'pantaloons kankurgachi']
  },
  {
    id: 'beleghata',
    nameEn: 'Beleghata Building More',
    nameBn: 'বেলেঘাটা বিল্ডিং মোড়',
    area: 'East',
    lat: 22.5673,
    lng: 88.3976,
    aliases: ['beleghata', 'বেলেঘাটা', 'building more']
  },
  {
    id: 'chingrighata',
    nameEn: 'Chingrighata More',
    nameBn: 'চিংড়িঘাটা মোড়',
    area: 'East',
    lat: 22.5594,
    lng: 88.4112,
    aliases: ['chingrighata', 'চিংড়িঘাটা', 'bypass', 'nicco park']
  },
  {
    id: 'karunamoyee',
    nameEn: 'Salt Lake Karunamoyee',
    nameBn: 'সল্টলেক করুণাময়ী',
    area: 'Salt Lake',
    lat: 22.5856,
    lng: 88.4209,
    aliases: ['karunamoyee', 'salt lake', 'করুণাময়ী', 'সল্টলেক']
  },
  {
    id: 'sector_v',
    nameEn: 'Salt Lake Sector V (Wipro)',
    nameBn: 'সেক্টর ৫ (উইপ্রো মোড়)',
    area: 'Salt Lake',
    lat: 22.5747,
    lng: 88.4337,
    aliases: ['sector 5', 'sector v', 'sec 5', 'wipro', 'technopolis', 'সেক্টর ৫', 'উইপ্রো']
  },
  {
    id: 'biswa_bangla',
    nameEn: 'New Town (Biswa Bangla Gate)',
    nameBn: 'নিউটাউন (নারকেলবাগান)',
    area: 'New Town',
    lat: 22.5797,
    lng: 88.4596,
    aliases: ['new town', 'newtown', 'biswa bangla', 'narkelbagan', 'নিউটাউন', 'নারকেলবাগান']
  },
  {
    id: 'park_circus',
    nameEn: 'Park Circus 7-Point',
    nameBn: 'পার্ক সার্কাস ৭-পয়েন্ট',
    area: 'South-Central',
    lat: 22.5435,
    lng: 88.3665,
    aliases: ['park circus', '7 point', 'seven point', 'পার্ক সার্কাস']
  },
  {
    id: 'science_city',
    nameEn: 'Science City More',
    nameBn: 'সায়েন্স সিটি মোড়',
    area: 'EM Bypass',
    lat: 22.5403,
    lng: 88.3965,
    aliases: ['science city', 'সায়েন্স সিটি', 'parama island']
  },
  {
    id: 'exide',
    nameEn: 'Exide More (Rabindra Sadan)',
    nameBn: 'এক্সাইড মোড় (রবীন্দ্র সদন)',
    area: 'South-Central',
    lat: 22.5406,
    lng: 88.3477,
    aliases: ['exide', 'exide more', 'rabindra sadan', 'nandan', 'এক্সাইড', 'রবীন্দ্র সদন']
  },
  {
    id: 'hazra',
    nameEn: 'Hazra More',
    nameBn: 'হাজরা মোড়',
    area: 'South',
    lat: 22.5236,
    lng: 88.3465,
    aliases: ['hazra', 'hazra more', 'kalighat', 'jatin das park', 'হাজরা', 'কালীঘাট']
  },
  {
    id: 'rashbehari',
    nameEn: 'Rashbehari More',
    nameBn: 'রাসবিহারী মোড়',
    area: 'South',
    lat: 22.5174,
    lng: 88.3458,
    aliases: ['rashbehari', 'lake mall', 'রাসবিহারী']
  },
  {
    id: 'gariahat',
    nameEn: 'Gariahat More',
    nameBn: 'গড়িয়াহাট মোড়',
    area: 'South',
    lat: 22.5175,
    lng: 88.3654,
    aliases: ['gariahat', 'gariahat more', 'ballygunge', 'গড়িয়াহাট']
  },
  {
    id: 'ruby',
    nameEn: 'Ruby Hospital More',
    nameBn: 'রুবি মোড়',
    area: 'EM Bypass',
    lat: 22.5137,
    lng: 88.4017,
    aliases: ['ruby', 'ruby more', 'acropolis', 'kasba', 'রুবি']
  },
  {
    id: 'jadavpur',
    nameEn: 'Jadavpur 8B Bus Stand',
    nameBn: 'যাদবপুর ৮বি',
    area: 'South',
    lat: 22.4981,
    lng: 88.3694,
    aliases: ['jadavpur', '8b', 'ju', 'যাদবপুর', '৮বি']
  },
  {
    id: 'tollygunge',
    nameEn: 'Tollygunge Phari (Karunamoyee)',
    nameBn: 'টালিগঞ্জ ফাঁড়ি',
    area: 'South',
    lat: 22.4986,
    lng: 88.3452,
    aliases: ['tollygunge', 'tolly', 'phari', 'mahanayak', 'টালিগঞ্জ']
  },
  {
    id: 'garia',
    nameEn: 'Garia More',
    nameBn: 'গড়িয়া মোড়',
    area: 'Deep South',
    lat: 22.4666,
    lng: 88.3932,
    aliases: ['garia', 'garia more', 'kavi nazrul', 'গড়িয়া']
  },
  {
    id: 'behala',
    nameEn: 'Behala Chowrasta',
    nameBn: 'বেহালা চৌরাস্তা',
    area: 'South-West',
    lat: 22.4872,
    lng: 88.3106,
    aliases: ['behala', 'chowrasta', 'বেহালা', 'চৌরাস্তা']
  },
  {
    id: 'taratala',
    nameEn: 'Taratala More',
    nameBn: 'তারাতলা মোড়',
    area: 'South-West',
    lat: 22.5094,
    lng: 88.3084,
    aliases: ['taratala', 'majerhat', 'তারাতলা']
  },
  {
    id: 'banipur',
    nameEn: 'Banipur More (Habra)',
    nameBn: 'বাণীপুর মোড় (হাবড়া)',
    area: 'North 24 Pgs',
    lat: 22.838,
    lng: 88.6495,
    aliases: ['banipur', 'banipur habra', 'banipur chowk', 'বাণীপুর', 'বাণিপুর']
  },
  {
    id: 'habra',
    nameEn: 'Habra Bus Stand',
    nameBn: 'হাবড়া বাস স্ট্যান্ড',
    area: 'North 24 Pgs',
    lat: 22.8428,
    lng: 88.6531,
    aliases: ['habra', 'habra station', 'jessore road habra', 'হাবড়া']
  },
  {
    id: 'ashoknagar',
    nameEn: 'Ashoknagar Building More',
    nameBn: 'অশোকনগর বিল্ডিং মোড়',
    area: 'North 24 Pgs',
    lat: 22.833,
    lng: 88.6368,
    aliases: ['ashoknagar', 'kalyangarh', 'অশোকনগর']
  },
  {
    id: 'barasat',
    nameEn: 'Barasat Champadali More',
    nameBn: 'বারাসত চম্পাদালি মোড়',
    area: 'North 24 Pgs',
    lat: 22.7228,
    lng: 88.481,
    aliases: ['barasat', 'champadali', 'dakbungalow', 'বারাসত', 'চম্পাদালি']
  },
  {
    id: 'madhyamgram',
    nameEn: 'Madhyamgram Chowmatha',
    nameBn: 'মধ্যমগ্রাম চৌমাথা',
    area: 'North 24 Pgs',
    lat: 22.6926,
    lng: 88.4654,
    aliases: ['madhyamgram', 'chowmatha', 'মধ্যমগ্রাম', 'চৌমাথা']
  }
];

export const CURATED_ROUTES = [
  {
    id: 'r-215a',
    number: '215A',
    operatorType: 'Private',
    nameEn: 'Salt Lake Karunamoyee — Howrah Station',
    nameBn: 'করুণাময়ী — হাওড়া স্টেশন',
    frequencyMins: 8,
    firstBus: '05:30',
    lastBus: '22:15',
    yatriSathiCovered: false,
    boardingHints: {
      ultadanga: {
        en: 'Stand near Hudco Bus Bay toward Khanna / Maniktala.',
        bn: 'খন্না/মানিকতলা মুখী হুদকো বাস স্টপের সামনে দাঁড়ান।'
      },
      howrah: {
        en: 'Howrah Station Bus Terminus, Bay 4 (Private buses).',
        bn: 'হাওড়া স্টেশন বাস টার্মিনাস, বে ৪ (প্রাইভেট বাস)।'
      }
    },
    stopIds: ['karunamoyee', 'ultadanga', 'kankurgachi', 'sealdah', 'college_street', 'mg_road', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-s12',
    number: 'S-12',
    operatorType: 'WBTC State',
    nameEn: 'New Town — Howrah Station',
    nameBn: 'নিউটাউন — হাওড়া স্টেশন',
    frequencyMins: 12,
    firstBus: '06:00',
    lastBus: '22:00',
    yatriSathiCovered: true,
    boardingHints: {
      sector_v: {
        en: 'Board at Wipro More service road stop.',
        bn: 'উইপ্রো মোড় সার্ভিস রোড স্টপ থেকে উঠুন।'
      }
    },
    stopIds: ['biswa_bangla', 'sector_v', 'chingrighata', 'beleghata', 'sealdah', 'esplanade', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-30c',
    number: '30C',
    operatorType: 'Private',
    nameEn: 'Hatiara / Airport — Esplanade (Dharmatala)',
    nameBn: 'এয়ারপোর্ট / বাগুইআটি — ধর্মতলা',
    frequencyMins: 10,
    firstBus: '05:45',
    lastBus: '22:00',
    yatriSathiCovered: false,
    boardingHints: {
      laketown: {
        en: 'VIP Road Clock Tower stop toward Ultadanga.',
        bn: 'ভিআইপি রোড ক্লক টাওয়ারের উল্টোডাঙা মুখী স্টপ।'
      }
    },
    stopIds: ['airport', 'nagerbazar', 'laketown', 'ultadanga', 'shyambazar', 'college_street', 'esplanade']
  },
  {
    id: 'r-45',
    number: '45',
    operatorType: 'Private',
    nameEn: 'Airport Gate 1 — Garia Station / More',
    nameBn: 'এয়ারপোর্ট — গড়িয়া মোড়',
    frequencyMins: 12,
    firstBus: '05:50',
    lastBus: '21:45',
    yatriSathiCovered: true,
    boardingHints: {
      ruby: {
        en: 'EM Bypass flank opposite Acropolis Mall.',
        bn: 'অ্যাক্রোপলিস মলের উল্টো দিকে বাইপাস স্টপ।'
      }
    },
    stopIds: ['airport', 'laketown', 'ultadanga', 'chingrighata', 'science_city', 'ruby', 'garia']
  },
  {
    id: 'r-223',
    number: '223',
    operatorType: 'Private',
    nameEn: 'BT College (Dunlop) — Golf Green / Jadavpur',
    nameBn: 'ডানলপ — যাদবপুর ৮বি',
    frequencyMins: 10,
    firstBus: '06:00',
    lastBus: '21:30',
    yatriSathiCovered: true,
    boardingHints: {
      shyambazar: {
        en: 'Bhupen Bose Avenue side near 5-point crossing.',
        bn: 'পাঁচ মাথার মোড়ে ভূপেন বোস অ্যাভিনিউ-এর দিকে।'
      }
    },
    stopIds: ['dunlop', 'shyambazar', 'mg_road', 'sealdah', 'park_circus', 'gariahat', 'jadavpur']
  },
  {
    id: 'r-234-1',
    number: '234/1',
    operatorType: 'Private',
    nameEn: 'Belghoria / Dunlop — Golf Green via Gariahat',
    nameBn: 'ডানলপ — গড়িয়াহাট — টালিগঞ্জ',
    frequencyMins: 14,
    firstBus: '06:15',
    lastBus: '21:15',
    yatriSathiCovered: false,
    boardingHints: {},
    stopIds: ['dunlop', 'shyambazar', 'college_street', 'esplanade', 'exide', 'hazra', 'rashbehari', 'gariahat', 'tollygunge']
  },
  {
    id: 'r-m14',
    number: 'M-14 (Mini)',
    operatorType: 'Minibus',
    nameEn: 'Gariahat — Howrah Station (via Park Circus & Esplanade)',
    nameBn: 'গড়িয়াহাট — হাওড়া মিনিবাস',
    frequencyMins: 7,
    firstBus: '06:00',
    lastBus: '22:00',
    yatriSathiCovered: false,
    boardingHints: {
      gariahat: {
        en: 'Board beneath Gariahat Flyover (Ballygunge Phari side).',
        bn: 'গড়িয়াহাট ফ্লাইওভারের নিচে বালিগঞ্জ ফাঁড়ি মুখী দিক।'
      }
    },
    stopIds: ['gariahat', 'park_circus', 'esplanade', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-s9',
    number: 'S-9',
    operatorType: 'WBTC State',
    nameEn: 'Jadavpur 8B — Karunamoyee (via EM Bypass)',
    nameBn: 'যাদবপুর ৮বি — করুণাময়ী',
    frequencyMins: 15,
    firstBus: '06:15',
    lastBus: '21:30',
    yatriSathiCovered: true,
    boardingHints: {
      jadavpur: {
        en: '8B Bus Stand central bay.',
        bn: '৮বি বাস স্ট্যান্ডের মূল বে।'
      }
    },
    stopIds: ['jadavpur', 'gariahat', 'ruby', 'science_city', 'chingrighata', 'sector_v', 'karunamoyee']
  },
  {
    id: 'r-kb16',
    number: 'KB-16',
    operatorType: 'Private',
    nameEn: 'Sector V — Behala Chowrasta (via Bypass & Gariahat)',
    nameBn: 'সেক্টর ৫ — বেহালা চৌরাস্তা',
    frequencyMins: 15,
    firstBus: '06:30',
    lastBus: '21:15',
    yatriSathiCovered: false,
    boardingHints: {
      rashbehari: {
        en: 'Southern Avenue / Rashbehari crossing west-bound.',
        bn: 'রাসবিহারী মোড় পশ্চিমমুখী স্টপ।'
      }
    },
    stopIds: ['sector_v', 'chingrighata', 'science_city', 'ruby', 'gariahat', 'rashbehari', 'tollygunge', 'taratala', 'behala']
  },
  {
    id: 'r-3c1',
    number: '3C/1',
    operatorType: 'Private',
    nameEn: 'Nagerbazar — Anandapur / Ruby (via Ultadanga)',
    nameBn: 'নাগেরবাজার — উল্টোডাঙা — রুবি',
    frequencyMins: 11,
    firstBus: '06:00',
    lastBus: '21:30',
    yatriSathiCovered: false,
    boardingHints: {},
    stopIds: ['nagerbazar', 'laketown', 'ultadanga', 'kankurgachi', 'beleghata', 'chingrighata', 'science_city', 'ruby']
  },
  {
    id: 'r-e1',
    number: 'E-1',
    operatorType: 'WBTC State',
    nameEn: 'Jadavpur 8B — Howrah Station (via Exide)',
    nameBn: 'যাদবপুর ৮বি — এক্সাইড — হাওড়া',
    frequencyMins: 10,
    firstBus: '05:45',
    lastBus: '22:30',
    yatriSathiCovered: true,
    boardingHints: {
      exide: {
        en: 'Exide More north-bound stop outside Rabindra Sadan Metro Gate 1.',
        bn: 'রবীন্দ্র সদন মেট্রো গেট ১-এর সামনে উত্তরমুখী স্টপ।'
      }
    },
    stopIds: ['jadavpur', 'gariahat', 'rashbehari', 'hazra', 'exide', 'esplanade', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-12c',
    number: '12C',
    operatorType: 'Private',
    nameEn: 'Behala Chowrasta — Howrah Station',
    nameBn: 'বেহালা চৌরাস্তা — হাওড়া স্টেশন',
    frequencyMins: 9,
    firstBus: '05:45',
    lastBus: '22:00',
    yatriSathiCovered: false,
    boardingHints: {
      behala: {
        en: 'Diamond Harbour Road Chowrasta north-bound.',
        bn: 'ডায়মন্ড হারবার রোডে চৌরাস্তার উত্তরমুখী স্টপ।'
      }
    },
    stopIds: ['behala', 'taratala', 'hazra', 'exide', 'esplanade', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-s37a',
    number: 'S-37A (Mini)',
    operatorType: 'Minibus',
    nameEn: 'Shyambazar — Garia More (via Sealdah & Gariahat)',
    nameBn: 'শ্যামবাজার — গড়িয়া মোড় মিনিবাস',
    frequencyMins: 12,
    firstBus: '06:15',
    lastBus: '21:15',
    yatriSathiCovered: false,
    boardingHints: {},
    stopIds: ['shyambazar', 'ultadanga', 'kankurgachi', 'sealdah', 'park_circus', 'gariahat', 'jadavpur', 'garia']
  },
  {
    id: 'r-ac12',
    number: 'AC-12',
    operatorType: 'AC Shuttle',
    nameEn: 'New Town — Howrah Station (via Sector V & Exide)',
    nameBn: 'নিউটাউন — সেক্টর ৫ — হাওড়া (এসি)',
    frequencyMins: 18,
    firstBus: '06:45',
    lastBus: '21:30',
    yatriSathiCovered: true,
    boardingHints: {
      sector_v: {
        en: 'Board near College More / Wipro Gate AC shelter.',
        bn: 'উইপ্রো গেট এসি শেল্টার থেকে উঠুন।'
      }
    },
    stopIds: ['biswa_bangla', 'sector_v', 'chingrighata', 'science_city', 'park_circus', 'exide', 'esplanade', 'howrah']
  },
  {
    id: 'r-dn21',
    number: 'DN-21',
    operatorType: 'Private',
    nameEn: 'Banipur / Habra — Ultadanga (via Barasat & Airport)',
    nameBn: 'বাণীপুর / হাবড়া — উল্টোডাঙা',
    frequencyMins: 14,
    firstBus: '05:30',
    lastBus: '21:15',
    yatriSathiCovered: false,
    boardingHints: {
      banipur: {
        en: 'Banipur Chowk / Jessore Road stop toward Ashoknagar & Barasat.',
        bn: 'বাণীপুর চক / যশোর রোড থেকে অশোকনগর-বারাসত মুখী স্টপে দাঁড়ান।'
      },
      barasat: {
        en: 'Champadali More VIP Road side bay toward Madhyamgram & Ultadanga.',
        bn: 'চম্পাদালি মোড় থেকে মধ্যমগ্রাম/উল্টোডাঙা মুখী বাস বে।'
      }
    },
    stopIds: ['habra', 'banipur', 'ashoknagar', 'barasat', 'madhyamgram', 'airport', 'nagerbazar', 'laketown', 'ultadanga']
  },
  {
    id: 'r-ac2',
    number: 'AC-2',
    operatorType: 'AC Shuttle',
    nameEn: 'Barasat — Howrah Station (via Airport & Ultadanga)',
    nameBn: 'বারাসত — হাওড়া স্টেশন (এসি)',
    frequencyMins: 16,
    firstBus: '06:15',
    lastBus: '21:30',
    yatriSathiCovered: true,
    boardingHints: {
      barasat: {
        en: 'Barasat Champadali WBTC AC Bay toward Airport & Howrah.',
        bn: 'বারাসত চম্পাদালি WBTC এসি বাস স্ট্যান্ড।'
      }
    },
    stopIds: ['barasat', 'madhyamgram', 'airport', 'laketown', 'ultadanga', 'mg_road', 'bbd_bag', 'howrah']
  },
  {
    id: 'r-dn17',
    number: 'DN-17',
    operatorType: 'Private',
    nameEn: 'Barasat — Esplanade (via Airport, Sealdah)',
    nameBn: 'বারাসত — ধর্মতলা (এয়ারপোর্ট ও শিয়ালদহ হয়ে)',
    frequencyMins: 12,
    firstBus: '05:45',
    lastBus: '21:45',
    yatriSathiCovered: false,
    boardingHints: {
      madhyamgram: {
        en: 'Madhyamgram Chowmatha Jessore Road south-bound stop.',
        bn: 'মধ্যমগ্রাম চৌমাথা যশোর রোড দক্ষিণমুখী স্টপ।'
      }
    },
    stopIds: ['barasat', 'madhyamgram', 'airport', 'laketown', 'ultadanga', 'kankurgachi', 'sealdah', 'esplanade']
  },
  {
    id: 'r-201',
    number: '201',
    operatorType: 'Private',
    nameEn: '201 Bus Stand (Nimta) — Salt Lake Sector V',
    nameBn: '২০১ বাস স্ট্যান্ড (নিমতা) — সেক্টর ৫',
    frequencyMins: 10,
    firstBus: '05:45',
    lastBus: '21:45',
    yatriSathiCovered: false,
    boardingHints: {
      nimta_201: {
        en: 'Board inside Nimta 201 Bus Stand on M.B. Road toward Dunlop & Shyambazar.',
        bn: 'নিমতা এম.বি. রোডে ২০১ বাস স্ট্যান্ডের ভেতর থেকে ডানলপ-শ্যামবাজার মুখী বাস ধরুন।'
      },
      dunlop: {
        en: 'Dunlop BT Road south-bound bay toward Shyambazar & Salt Lake.',
        bn: 'ডানলপ বি.টি. রোডের দক্ষিণমুখী বাস বে।'
      }
    },
    stopIds: ['nimta_201', 'dunlop', 'shyambazar', 'ultadanga', 'karunamoyee', 'sector_v']
  }
];
