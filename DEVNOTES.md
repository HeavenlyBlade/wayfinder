# WAYFINDER — Developer Notes

AR campus navigation app for St. Anne College Lucena Inc. (SACLI).
React Native + Expo (frontend), FastAPI + PostgreSQL on Supabase (backend).

---

## Stack

| Layer | Tech |
|-------|------|
| Frontend | React Native 0.81.5, Expo 54, React Navigation (Stack) |
| AR | expo-camera (CameraView), expo-sensors (Magnetometer), SVG arrow (react-native-svg) |
| Backend | FastAPI (Python), deployed on Vercel |
| Database | PostgreSQL via Supabase free tier (pooler connection) |
| Pathfinding | A* — runs on backend (server-side) and on-device (offline fallback) |
| Sensors | expo-location, expo-sensors, expo-audio |

**Note:** No Three.js or expo-gl are used. The AR "3D" arrow is a perspective-illusion built with SVG polygons in react-native-svg.

---

## Project Structure

```
WAYFINDER-FULLPACKAGE/
├── wayfinder/                      ← React Native app (Expo)
│   ├── App.js                      ← Root navigator + SettingsProvider wrapper
│   ├── DEVNOTES.md                 ← This file
│   └── src/
│       ├── screens/
│       │   ├── SplashScreen.js     ← Animated 3s intro
│       │   ├── HomeScreen.js       ← Quick destinations + search entry
│       │   ├── MapScreen.js        ← Google satellite map, building cards, route overlay
│       │   ├── ARScreen.js         ← Live camera + SVG 3D arrow navigation
│       │   ├── SettingsScreen.js   ← Language picker + dev tools (tutorial reset, survey)
│       │   ├── AboutScreen.js      ← App info, tech stack, developer credits
│       │   └── SurveyScreen.js     ← DEV TOOL: GPS coordinate collection
│       ├── components/
│       │   ├── BuildingCard.js     ← Building info card, navigate button, floor trigger
│       │   ├── FloorBrowser.js     ← Bottom sheet: floor tabs + scrollable room list
│       │   ├── BottomPanel.js      ← Draggable panel: explore / route / about tabs
│       │   ├── SearchModal.js      ← Full-screen search by name, room, facility
│       │   ├── StatusChips.js      ← GPS status indicator chip
│       │   ├── BuildingIcon.js     ← Icon renderer keyed by building.icon string
│       │   └── icons/index.js      ← All SVG icon components
│       ├── hooks/
│       │   └── useLocation.js      ← GPS position + north-referenced compass heading
│       ├── context/
│       │   └── SettingsContext.js  ← Global settings (language only), persisted via AsyncStorage
│       ├── services/
│       │   └── api.js              ← Backend fetch calls (all with timeout + res.ok check)
│       ├── utils/
│       │   ├── pathfinding.js      ← A* search, nearestNode, getWaypoints
│       │   ├── arMath.js           ← GPS → screen projection, Haversine distance
│       │   ├── gpsToSvg.js         ← GPS → SVG coordinate mapping
│       │   ├── offlineVoice.js     ← Building alias/keyword table (kept for future use)
│       │   ├── indoorDetection.js  ← Indoor building detection
│       │   └── networkStatus.js    ← Internet connectivity check (pings /health)
│       └── constants/
│           ├── api.js              ← API_BASE URL (single source of truth)
│           ├── buildings.js        ← All building data, floors, rooms, QUICK_DESTINATIONS
│           ├── campusGraph.js      ← NODES + EDGES for local A* (see GPS Survey section)
│           ├── i18n.js             ← English / Filipino translations
│           └── theme.js            ← colors, radius, fonts design tokens
│
└── wayfinder-backend/              ← FastAPI backend
    ├── main.py                     ← App entry, CORS, router registration
    ├── database.py                 ← SQLAlchemy engine, get_db() session
    ├── models.py                   ← CampusNode, CampusEdge, Building ORM models
    ├── seed.py                     ← Populates all three DB tables from hardcoded data
    ├── SECURITY_ACTION_REQUIRED.md ← Action items for rotating leaked secrets
    ├── routers/
    │   ├── navigation.py           ← GET /buildings, POST /route
    │   └── voice.py                ← POST /voice/command (rate-limited, size-checked)
    └── utils/
        └── groq_ai.py              ← transcribe_audio() + parse_navigation_intent()
```

---

## Environment Variables

**Backend** (`wayfinder-backend/.env`):
```
GROQ_API_KEY=...        # Get from console.groq.com
DATABASE_URL=postgresql://...  # Supabase session pooler string
APP_HOST=0.0.0.0
APP_PORT=8000
```

**Frontend** (`src/constants/api.js`):
```js
export const API_BASE = "https://wayfinder-backend-woad.vercel.app";
```
Swap to `http://<your-local-IP>:8000` to test against a local backend instance.

---

## Backend API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | `{"status":"ok"}` — pinged by frontend to check connectivity |
| GET | `/navigation/buildings` | Returns all buildings as JSON array |
| POST | `/navigation/route` | Server-side A* — returns ordered waypoints |
| POST | `/voice/command` | Audio → Whisper STT → LLaMA intent → destination_id |

**Route request body:**
```json
{ "user_lat": 13.961, "user_lng": 121.612, "destination_id": "main_building" }
```
**Route response:**
```json
{ "start": "J1", "destination": "main_building", "waypoints": [...], "node_count": 4 }
```
**Voice command:**
```
POST /voice/command?language=fil   (language param optional — omit for auto-detect)
Body: multipart/form-data, field "audio", content-type audio/*
```
**Voice response:**
```json
{ "transcript": "...", "destination_id": "main_building", "confidence": 0.95, "reply": "..." }
```

The voice endpoint is rate-limited to 10 requests per 60 seconds per IP and rejects audio larger than 10 MB.

---

## Database (Supabase)

- **Provider:** Supabase free tier
- **Tables:** `campus_nodes`, `campus_edges`, `buildings`
- **RLS:** Disabled — intentional, public navigation data
- **⚠️ Supabase pauses after 7 days of inactivity.** Restore at supabase.com/dashboard, then re-seed.

**Re-seed after restore:**
```bash
cd wayfinder-backend
.\venv\Scripts\python.exe seed.py   # Windows
# or
python seed.py                      # if venv is activated
```

---

## Settings

Stored in AsyncStorage under key `wayfinder_settings`.

| Key | Default | What it does |
|-----|---------|-------------|
| `language` | `"en"` | UI language: `"en"` (English) or `"fil"` (Filipino) |

The app previously had 4 additional toggles (`arMode`, `gpsTracking`, `voiceCommands`, `offlineMode`) — these were removed because the features they controlled were not fully implemented. Navigation always uses AR mode; GPS tracking is always on; voice commands are not available in the current build.

---

## AR Navigation

Flow: `MapScreen → navigate("AR", { destinationId })` → `ARScreen`

1. Waits for GPS lock
2. Fetches route from backend → falls back to on-device A* → falls back to straight line to destination
3. Interpolates waypoints into orbs every 6 metres (`buildOrbTrail`)
4. Projects each orb from GPS → screen coordinates using compass heading + 65° H-FOV (`arMath.js`)
5. Orbs consumed as user walks within 4 m; re-route triggered if user drifts >40 m
6. Arrival at 12 m from destination node
7. **Visual-only** — no TTS

**Compass offset:** A hardcoded `DEFAULT_COMPASS_OFFSET = -260` (calibrated at SACLI campus) is applied to the magnetometer reading. This value is location-specific. Use the compass calibrator in the AR screen to fine-tune if direction accuracy feels off.

---

## GPS Tracking & Filtering System (v8.1)

Professional-grade GPS tracking with multi-stage validation, Kalman filtering, and route snapping for smooth and accurate navigation.

### Three-Stage GPS Validation Pipeline

Implemented in `src/hooks/useLocation.js` to reject bad GPS fixes before they corrupt navigation state:

**Stage 1: Accuracy Gate**
- Rejects GPS fixes with accuracy > 30m
- Filters multipath errors (GPS reflections off buildings)
- Weak signal fixes discarded immediately

**Stage 2: Speed Sanity Check**
- Rejects impossible speed changes (> 8 m/s = ~29 km/h)
- Prevents "GPS teleports" near buildings
- Walking speed is typically 1-2 m/s, running ~3-4 m/s

**Stage 3: Kalman Filtering**
- 2D Kalman filter smooths remaining valid fixes
- Reduces jitter by ~70-80%
- Adapts to GPS accuracy (better accuracy = trust measurement more)
- Predicts position based on velocity for smooth movement

**Benefits:**
- Chevron moves smoothly without sudden jumps
- Multipath errors filtered automatically
- Professional navigation feel

### Kalman Filter Implementation

**File:** `src/utils/kalmanFilter.js`

Simple 2D Kalman filter that processes latitude and longitude independently:

**State:** `[position, velocity]` for each dimension  
**Measurement Noise (R):** Scales with GPS accuracy (accuracy² / 1000)  
**Process Noise (Q):** 3 (constant motion uncertainty)

**Algorithm:**
1. **Predict:** position += velocity × dt, covariance += Q
2. **Update:** Kalman gain K = P / (P + R)
3. **Correct:** position = predicted + K × (measurement - predicted)
4. **Velocity:** Estimated from position change

**Tuning parameters:**
- R adapts automatically based on reported GPS accuracy
- Q = 3 provides good balance between smoothness and responsiveness
- Increase Q for faster response to real movement
- Decrease Q for more aggressive smoothing

### Route Snapping

**File:** `src/utils/routeSnapping.js`

Projects user position onto the active route segment to keep the chevron centered on the path line.

**How it works:**
1. Find closest point on active segment (perpendicular projection)
2. Calculate distance from user to closest point
3. If distance ≤ 15m tolerance, return snapped position
4. Otherwise return raw position (legitimately off-path)

**Applied to:**
- MapScreen: Chevron display on map
- ARScreen: AR arrow positioning

**NOT applied to:**
- Arrival detection (uses raw GPS)
- Off-path detection (uses raw GPS)
- Route progression (uses raw GPS)

**Result:** Chevron glides smoothly along the blue path line when user is on correct route, but still shows actual position when genuinely off-path.

### Integration Points

**useLocation.js:**
- Validates GPS fixes through 3-stage pipeline
- Applies Kalman filter to accepted fixes
- Logs rejected fixes to console for debugging

**MapScreen.js:**
- Tracks active segment index
- Applies route snapping to displayed chevron
- Uses raw GPS for arrival detection

**ARScreen.js:**
- Applies route snapping to AR arrow display
- Uses raw GPS for progression and off-path detection
- Ensures AR and map chevrons match visually

### Debugging

GPS rejections are logged to console:
```
[GPS] Rejected: accuracy too poor 45.2
[GPS] Rejected: impossible speed 12.3 m/s
```

Use these logs to understand GPS behavior in different areas of campus. High rejection rates near buildings are expected (multipath interference).

---

## 🚧 GPS Survey — CRITICAL PENDING TASK

**This is the main blocker before the app can navigate accurately on campus.**

The junction nodes in `campusGraph.js` are estimated placeholder coordinates. Walk the campus with the Survey Tool and record real junction positions so A* routes and AR orbs align with actual footpaths.

### How to do the survey

1. **Open the app** → Settings → DEV TOOLS → GPS Survey Tool
2. **Walk to each junction** — stand at the centre of the footpath intersection
3. **Wait for green lock** (accuracy ≤ 5 m, ideally ≤ 3 m)
4. **Tap the quick-save button** for that point
5. At the end, tap **Copy JSON** to copy all points
6. **Update two files** with the real coordinates:

**`src/constants/campusGraph.js`** — update the `NODES` section  
**`wayfinder-backend/seed.py`** — update the matching entries, then re-seed

---

## How to Run Locally

### Backend:
```bash
cd wayfinder-backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend:
```bash
cd wayfinder

npm run web              # Browser (UI only, no camera/GPS)
npm start                # Expo Go via QR code (limited native)
npx expo run:android     # Full build on connected device (all features)
npm start --dev-client   # Hot reload after dev build is installed
```

---

## Security Notes

See `wayfinder-backend/SECURITY_ACTION_REQUIRED.md` for steps to rotate the Groq API key and Supabase DATABASE_URL that were previously committed to git history.

---

## Key Design Decisions

- **3-level route fallback:** Backend A* → on-device A* → straight line. User always gets navigation.
- **No auth:** Public campus navigation data. All students use it immediately without login.
- **Vercel backend:** Free serverless tier, zero maintenance, adequate for campus-scale traffic.
- **Supabase free tier:** Fine for this scale. 7-day pause policy — just restore when needed.
- **expo-dev-client bundled:** Enables full native feature testing without EAS cloud builds.
- **Language toggle only in Settings:** The 4 navigation/voice toggles were removed; these features are hardcoded to their sensible defaults until fully implemented.
