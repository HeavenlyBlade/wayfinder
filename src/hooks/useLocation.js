import { useState, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { Magnetometer, Gyroscope, Accelerometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KalmanFilter } from '../utils/kalmanFilter';
import { distanceTo } from '../utils/arMath';

// Number of magnetometer samples to average for heading smoothness.
const HEADING_SAMPLES = 8;

// Storage key for the user-adjustable compass offset
const COMPASS_OFFSET_KEY = 'wayfinder_compass_offset';

// Default offset — calibrated to 170° to compensate for Android upright portrait
// camera axis vs sensor frame reversal (+180°) and local magnetic declination (-10°).
// Users can still fine-tune via the CAL button in AR screen.
const DEFAULT_COMPASS_OFFSET = 170;

// Load persisted compass offset — falls back to calibrated default if not set
let _compassOffset = DEFAULT_COMPASS_OFFSET;
AsyncStorage.getItem(COMPASS_OFFSET_KEY).then(val => {
  if (val !== null) _compassOffset = parseFloat(val) || DEFAULT_COMPASS_OFFSET;
});

export function setCompassOffset(degrees) {
  _compassOffset = degrees;
  AsyncStorage.setItem(COMPASS_OFFSET_KEY, String(degrees));
}

export function getCompassOffset() {
  return _compassOffset;
}

// GPS smoothing — 3-sample buffer with recency decay to eliminate pedestrian position lag
const GPS_BUFFER_SIZE = 3;

// GPS course blending
// When the device is moving, Location.watchPositionAsync provides pos.coords.heading
// (0–360°, true north, -1 when stationary) and pos.coords.speed (m/s).
// Below COURSE_MIN_SPEED we rely entirely on the magnetometer.
// Above COURSE_FULL_SPEED GPS course dominates fully.
// In between, the two sources are blended by speed-proportional weight.
const COURSE_MIN_SPEED  = 0.5;  // m/s — below this: magnetometer only
const COURSE_FULL_SPEED = 1.2;  // m/s — above this: GPS course fully trusted

// GPS Validation Pipeline — 3-stage filtering to reject bad fixes
// Stage 1: Accuracy gate (reject fixes with poor accuracy)
// Stage 2: Speed sanity check (reject teleport spikes)
// Stage 3: Kalman smoothing (apply to remaining valid fixes)
function validateAndFilterGPS(newLocation, lastLocation, kalmanFilter) {
  if (!newLocation?.coords) return null;
  const accuracy = newLocation.coords.accuracy ?? 999;
  const timestamp = Number.isFinite(newLocation.timestamp) ? newLocation.timestamp : Date.now();
  
  // ── STAGE 1: Accuracy Gate ──
  // Reject fixes with poor accuracy (multipath errors, weak signal)
  if (!Number.isFinite(accuracy) || accuracy > 30) {
    console.log('[GPS] Rejected: accuracy too poor', accuracy);
    return null;
  }
  
  // ── STAGE 2: Speed Sanity Check ──
  // Reject impossible speed changes (GPS "teleports" near buildings)
  if (lastLocation) {
    const timeDelta = (timestamp - lastLocation.timestamp) / 1000; // seconds
    if (timeDelta > 0) {
      const distance = distanceTo(
        newLocation.coords.latitude,
        newLocation.coords.longitude,
        lastLocation.lat,
        lastLocation.lng
      ); // meters
      const speed = distance / timeDelta; // m/s
      
      // 8 m/s = ~29 km/h, way too fast for walking (even running is ~3-4 m/s)
      if (speed > 8) {
        console.log('[GPS] Rejected: impossible speed', speed.toFixed(1), 'm/s');
        return null;
      }
    }
  }
  
  // ── STAGE 3: Kalman Filtering ──
  // Apply Kalman filter to smooth remaining valid fixes
  const filtered = kalmanFilter.update(
    newLocation.coords.latitude,
    newLocation.coords.longitude,
    accuracy,
    timestamp
  );
  
  return {
    lat: filtered.lat,
    lng: filtered.lng,
    altitude: newLocation.coords.altitude ?? 0,
    speed: newLocation.coords.speed ?? 0,
    accuracy: accuracy,
    timestamp,
  };
}

// Compute smoothed lat/lng with exponential recency weighting:
// Most recent fix gets the highest weight so pedestrian position does not lag behind.
function smoothedPosition(buffer) {
  if (buffer.length === 0) return null;
  let wSum = 0;
  let latSum = 0;
  let lngSum = 0;
  const n = buffer.length;
  for (let i = 0; i < n; i++) {
    const fix = buffer[i];
    // Age factor: 1.0 for newest fix, decaying for older fixes
    const ageFactor = Math.pow(0.5, (n - 1) - i);
    const w = (1 / Math.max(1, fix.accuracy)) * ageFactor;
    wSum   += w;
    latSum += fix.lat * w;
    lngSum += fix.lng * w;
  }
  return { lat: latSum / wSum, lng: lngSum / wSum };
}

export default function useLocation() {
  const [location,       setLocation]       = useState(null);
  const [heading,        setHeading]        = useState(0);
  const [error,          setError]          = useState(null);
  const [gpsReady,       setGpsReady]       = useState(false);
  const [gpsWarning,     setGpsWarning]     = useState(false);
  const [gpsQuality,     setGpsQuality]     = useState(null);
  const [compassQuality, setCompassQuality] = useState('good'); // 'good'|'fair'|'poor'
  const [magneticField,  setMagneticField]  = useState(45);     // microteslas (µT)

  const subRef        = useRef(null);
  const headingSubRef = useRef(null);
  const magRef        = useRef(null);
  const headingBuf    = useRef([]);
  
  // Kalman filter for GPS smoothing
  const kalmanFilterRef = useRef(new KalmanFilter());
  const lastLocationRef = useRef(null);  // For speed sanity check

  // GPS smoothing buffer — stores { lat, lng, altitude, accuracy }
  const gpsBufRef        = useRef([]);
  // GPS course heading from watchPositionAsync (valid when moving)
  const gpsCourseRef     = useRef(null); // null = not yet received / stationary
  // Warm-up gate
  const gpsReadyRef      = useRef(false);
  const warmupTimerRef   = useRef(null);

  // Gyroscope / Accelerometer fusion refs
  const gyroRef          = useRef(null);
  const accelRef         = useRef(null);
  const fusedHeadingRef  = useRef(null); // null = not yet initialized
  const lastTimestampRef = useRef(null);
  const accelDataRef     = useRef({ x: 0, y: 0, z: -1 }); // default: phone upright
  const magHeadingRef    = useRef(null);
  const lastHeadingStateRef = useRef(0);
  const lastHeadingTimeRef  = useRef(0);
  const isMovingRef      = useRef(false); // GPS hysteresis state
  const locationRef      = useRef(null); // Current location for speed access

  // Warm-up gate — 12-second fallback timer
  useEffect(() => {
    warmupTimerRef.current = setTimeout(() => {
      if (!gpsReadyRef.current) {
        gpsReadyRef.current = true;
        setGpsReady(true);
        setGpsWarning(true);
      }
    }, 12000);
    return () => {
      if (warmupTimerRef.current) clearTimeout(warmupTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function start() {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      if (active) {
        const validated = validateAndFilterGPS(pos, lastLocationRef.current, kalmanFilterRef.current);
        if (validated) {
          lastLocationRef.current = validated;
          const acc = validated.accuracy;
          const buf = gpsBufRef.current;
          buf.push({ lat: validated.lat, lng: validated.lng, altitude: validated.altitude, accuracy: acc });
          if (buf.length > GPS_BUFFER_SIZE) buf.shift();
          const smoothed = smoothedPosition(buf);
          if (smoothed) {
            const loc = { lat: smoothed.lat, lng: smoothed.lng, altitude: validated.altitude, speed: 0 };
            locationRef.current = loc;
            setLocation(loc);
          }
          // Warm-up gate: first fix with accuracy <= 15m clears the timer
          if (acc <= 15 && !gpsReadyRef.current) {
            gpsReadyRef.current = true;
            setGpsReady(true);
            if (warmupTimerRef.current) { clearTimeout(warmupTimerRef.current); warmupTimerRef.current = null; }
          }
          // Quality
          setGpsQuality(acc <= 10 ? 'good' : acc <= 20 ? 'fair' : 'poor');
        }
      }

      subRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,
          distanceInterval: 1, // 1m for responsive pedestrian tracking without freeze
        },
        pos => {
          if (pos.coords.accuracy > 35) return; // accept fixes up to 35m (campus building proximity)
          if (active) {
            const validated = validateAndFilterGPS(pos, lastLocationRef.current, kalmanFilterRef.current);
            if (!validated) return; // Validation failed — skip this fix
            
            lastLocationRef.current = validated;
            const acc   = validated.accuracy;
            const speed = validated.speed;
            const course = pos.coords.heading; // 0–360 true north, or -1 when stationary

            // Store GPS course when moving; clear when stationary
            if (course != null && course >= 0 && speed >= COURSE_MIN_SPEED) {
              gpsCourseRef.current = course;
              gpsCourseRef._speed  = speed;
            } else if (speed < COURSE_MIN_SPEED) {
              gpsCourseRef.current = null;
              gpsCourseRef._speed  = 0;
            }

            // Add to rolling buffer and compute weighted average
            const buf = gpsBufRef.current;
            buf.push({ lat: validated.lat, lng: validated.lng, altitude: validated.altitude, accuracy: acc });
            if (buf.length > GPS_BUFFER_SIZE) buf.shift();
            const smoothed = smoothedPosition(buf);
            if (smoothed) {
              const loc = { lat: smoothed.lat, lng: smoothed.lng, altitude: validated.altitude, speed };
              locationRef.current = loc;
              setLocation(loc);
            }
            // Warm-up gate: first fix with accuracy <= 15m clears the timer
            if (acc <= 15 && !gpsReadyRef.current) {
              gpsReadyRef.current = true;
              setGpsReady(true);
              if (warmupTimerRef.current) { clearTimeout(warmupTimerRef.current); warmupTimerRef.current = null; }
            }
            // Quality based on latest raw accuracy
            setGpsQuality(acc <= 10 ? 'good' : acc <= 20 ? 'fair' : 'poor');
          }
        }
      );

      // ── 1. Native OS Sensor Fusion Heading (Android Rotation Vector / iOS CoreLocation) ──
      let usingNativeHeading = false;
      try {
        headingSubRef.current = await Location.watchHeadingAsync((headingObj) => {
          if (!active) return;
          const h = (headingObj.trueHeading >= 0 ? headingObj.trueHeading : headingObj.magHeading);
          if (h != null && !isNaN(h)) {
            usingNativeHeading = true;
            const corrected = (h + _compassOffset + 360) % 360;

            // Map sensor accuracy level:
            // Android: 3 = HIGH, 2 = MEDIUM, 1 = LOW, 0 = UNRELIABLE
            // iOS: >0 accuracy in degrees (<12 is good, 12-25 fair, >25 poor, <0 uncalibrated)
            const accLevel = headingObj.accuracy;
            let quality = 'good';
            if (Platform.OS === 'android') {
              if (accLevel >= 3) quality = 'good';
              else if (accLevel === 2) quality = 'fair';
              else quality = 'poor';
            } else {
              if (accLevel < 0 || accLevel > 25) quality = 'poor';
              else if (accLevel > 12) quality = 'fair';
              else quality = 'good';
            }
            setCompassQuality(quality);

            // Native sensor fusion heading (hardware gyro+accel+mag) is already optimal;
            // do not override with noisy pedestrian GPS course when walking.
            commitHeading(corrected);
          }
        });
      } catch (err) {
        console.warn("[useLocation] watchHeadingAsync fallback to sensors", err);
      }

      // ── 2. Fallback Sensor Pipeline (Magnetometer + 3D Tilt + Gyroscope) ──
      const gyroAvailable = await Gyroscope.isAvailableAsync();

      // Set sensor update intervals
      if (gyroAvailable) Gyroscope.setUpdateInterval(33);
      Accelerometer.setUpdateInterval(33);
      Magnetometer.setUpdateInterval(50);

      // Throttled & deadbanded heading state updater
      // Caps UI updates to ~15 fps (66ms) and suppresses noise <0.75° to stop jitter
      function commitHeading(newHeading) {
        if (!active) return;
        const now = Date.now();
        const lastTime = lastHeadingTimeRef.current;
        const lastHeading = lastHeadingStateRef.current;

        // Throttle to at most ~15 updates/sec (66ms interval)
        if (now - lastTime < 66) return;

        let diff = Math.abs(newHeading - lastHeading);
        if (diff > 180) diff = 360 - diff;

        // Deadband: ignore fluctuations under 0.75° unless more than 250ms have elapsed
        if (diff < 0.75 && (now - lastTime < 250)) return;

        lastHeadingTimeRef.current = now;
        lastHeadingStateRef.current = newHeading;
        setHeading(newHeading);
      }

      // Blend magnetometer-derived heading with GPS course heading.
      // When stationary (gpsCourseRef is null) returns the mag heading unchanged.
      // As speed rises from COURSE_MIN_SPEED to COURSE_FULL_SPEED, GPS course
      // weight rises linearly from 0 to 1. Uses shortest-path circular interpolation
      // so the blend never snaps across the 0°/360° boundary.
      function blendWithGpsCourse(magHeading) {
        const gpsCourse = gpsCourseRef.current;
        const speed = locationRef.current?.speed ?? 0;
        
        // Hysteresis: require speed to exceed upper threshold to enable blending,
        // then require it to drop below lower threshold to disable
        if (speed > COURSE_FULL_SPEED && !isMovingRef.current) {
          isMovingRef.current = true;
        } else if (speed < COURSE_MIN_SPEED && isMovingRef.current) {
          isMovingRef.current = false;
        }
        
        if (!isMovingRef.current || gpsCourse === null || gpsCourse === undefined) {
          return magHeading;
        }

        const t = Math.min(1, Math.max(0,
          (speed - COURSE_MIN_SPEED) / (COURSE_FULL_SPEED - COURSE_MIN_SPEED)
        ));
        if (t <= 0) return magHeading;
        if (t >= 1) return gpsCourse;

        // Shortest-path circular interpolation
        let diff = gpsCourse - magHeading;
        if (diff >  180) diff -= 360;
        if (diff < -180) diff += 360;
        return ((magHeading + t * diff) + 360) % 360;
      }

      magRef.current = Magnetometer.addListener(({ x, y, z }) => {
        // Track overall magnetic field strength in microteslas (µT)
        // Earth's natural magnetic field is roughly 30–60 µT
        const fieldStrength = Math.round(Math.hypot(x, y, z));
        setMagneticField(fieldStrength);
        if (fieldStrength < 25 || fieldStrength > 72) {
          // Local magnetic interference detected (rebar, electronic equipment)
          setCompassQuality(prev => (prev === 'good' ? 'fair' : prev));
        }

        if (usingNativeHeading) return; // native heading takes precedence

        // ── Tilt-compensated heading ──────────────────────────────────────
        const { x: ax, y: ay, z: az } = accelDataRef.current;
        const mx = x;
        const my = y;
        const mz = z != null ? z : 0;

        const pitch = Math.atan2(-ax, Math.sqrt(ay * ay + az * az));
        const roll  = Math.atan2(ay, az);
        const Xh = mx * Math.cos(pitch) + mz * Math.sin(pitch);
        const Yh = mx * Math.sin(roll) * Math.sin(pitch) + my * Math.cos(roll) - mz * Math.sin(roll) * Math.cos(pitch);
        let magHeading = Math.atan2(-Yh, Xh) * (180 / Math.PI);
        magHeading = (magHeading + 360) % 360;

        // Smooth via circular buffer
        headingBuf.current.push(magHeading);
        if (headingBuf.current.length > HEADING_SAMPLES) {
          headingBuf.current.shift();
        }

        const buf = headingBuf.current;
        const sinSum = buf.reduce((s, a) => s + Math.sin(a * Math.PI / 180), 0);
        const cosSum = buf.reduce((s, a) => s + Math.cos(a * Math.PI / 180), 0);
        const smoothed = (Math.atan2(sinSum, cosSum) * 180 / Math.PI + 360) % 360;

        magHeadingRef.current = smoothed;

        if (fusedHeadingRef.current === null) {
          fusedHeadingRef.current = smoothed;
        }

        if (!gyroAvailable) {
          const corrected = (smoothed + _compassOffset + 360) % 360;
          commitHeading(blendWithGpsCourse(corrected));
        }
      });

      // Accelerometer subscriber — feeds tilt compensation
      accelRef.current = Accelerometer.addListener(({ x, y, z }) => {
        accelDataRef.current = { x, y, z };
      });

      // Gyroscope subscriber — 3D projection onto world vertical
      if (gyroAvailable) {
        gyroRef.current = Gyroscope.addListener(({ x: gx, y: gy, z: gz }) => {
          if (usingNativeHeading) return; // native heading takes precedence

          const now = Date.now();
          const dt = lastTimestampRef.current !== null
            ? (now - lastTimestampRef.current) / 1000
            : 0.016;
          lastTimestampRef.current = now;

          const magH = magHeadingRef.current;
          if (magH === null) return;

          const prev = fusedHeadingRef.current !== null ? fusedHeadingRef.current : magH;
          const ALPHA = 0.95;

          // Project 3D angular velocity onto gravity vector to get yaw rate in any phone orientation
          const { x: ax, y: ay, z: az } = accelDataRef.current;
          const gNorm = Math.hypot(ax, ay, az) || 1;
          const yawRate = (gx * (ax / gNorm) + gy * (ay / gNorm) + gz * (az / gNorm));

          let gyroContrib = prev + (-yawRate) * (180 / Math.PI) * dt;
          gyroContrib = ((gyroContrib % 360) + 360) % 360;

          let diff = magH - gyroContrib;
          if (diff >  180) diff -= 360;
          if (diff < -180) diff += 360;
          let fused = ((gyroContrib + (1 - ALPHA) * diff) + 360) % 360;
          fusedHeadingRef.current = fused;

          const corrected = (fused + _compassOffset + 360) % 360;
          commitHeading(blendWithGpsCourse(corrected));
        });
      }
    }

    start().catch(e => setError(e.message));

    return () => {
      active = false;
      subRef.current?.remove();
      headingSubRef.current?.remove();
      magRef.current?.remove();
      if (gyroRef.current) { gyroRef.current.remove(); gyroRef.current = null; }
      if (accelRef.current) { accelRef.current.remove(); accelRef.current = null; }
    };
  }, []);

  return { location, heading, error, gpsReady, gpsWarning, gpsQuality, compassQuality, magneticField };
}
