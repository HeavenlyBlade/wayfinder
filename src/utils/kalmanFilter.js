/**
 * kalmanFilter.js
 * 
 * Simple 2D Kalman filter for GPS coordinate smoothing.
 * Filters latitude and longitude independently to reduce GPS jitter
 * and predict smooth position updates.
 * 
 * Based on: https://github.com/nzjs/kalman-filter-js
 */

export class KalmanFilter {
  constructor() {
    // State: position and velocity for lat/lng
    this.lat = null;
    this.lng = null;
    this.latVelocity = 0;
    this.lngVelocity = 0;
    
    // Estimation error covariance
    this.latP = 1;
    this.lngP = 1;
    
    // Last timestamp for dt calculation
    this.lastTimestamp = null;
    
    // Tuning parameters
    this.Q = 3;  // Process noise (motion model uncertainty)
    this.baseR = 0.01;  // Base measurement noise (will be scaled by accuracy)
  }

  /**
   * Update the filter with a new GPS measurement
   * @param {number} lat - Latitude measurement
   * @param {number} lng - Longitude measurement
   * @param {number} accuracy - GPS accuracy in meters
   * @param {number} timestamp - Measurement timestamp in ms
   * @returns {{lat: number, lng: number}} Filtered position
   */
  update(lat, lng, accuracy = 10, timestamp = Date.now()) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return this.lat !== null ? { lat: this.lat, lng: this.lng } : { lat: 0, lng: 0 };
    }

    const ts = Number.isFinite(timestamp) ? timestamp : Date.now();
    const safeAccuracy = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 10;

    // Handle initial state
    if (this.lat === null) {
      this.lat = lat;
      this.lng = lng;
      this.lastTimestamp = ts;
      return { lat: this.lat, lng: this.lng };
    }

    // Calculate time delta
    const rawDt = this.lastTimestamp !== null ? (ts - this.lastTimestamp) / 1000 : 0.1;
    const dt = Number.isFinite(rawDt) ? rawDt : 0.1;
    this.lastTimestamp = ts;

    // Clamp dt to reasonable bounds (prevent huge jumps on app resume)
    const dtClamped = Math.min(Math.max(dt, 0.1), 2.0);

    // Measurement noise scales with reported GPS accuracy
    // Better accuracy = trust measurement more
    const R = Math.pow(safeAccuracy, 2) / 1000;

    // ── PREDICT STEP ──
    // State prediction: position += velocity * dt
    const latPred = this.lat + this.latVelocity * dtClamped;
    const lngPred = this.lng + this.lngVelocity * dtClamped;
    
    // Covariance prediction: P += Q
    const latPPred = this.latP + this.Q;
    const lngPPred = this.lngP + this.Q;

    // ── UPDATE STEP ──
    // Kalman gain: K = P / (P + R)
    const latK = latPPred / (latPPred + R);
    const lngK = lngPPred / (lngPPred + R);

    // State update: x = x_pred + K * (measurement - x_pred)
    this.lat = latPred + latK * (lat - latPred);
    this.lng = lngPred + lngK * (lng - lngPred);

    // Velocity update (simple finite difference)
    this.latVelocity = (this.lat - latPred) / dtClamped;
    this.lngVelocity = (this.lng - lngPred) / dtClamped;

    // Covariance update: P = (1 - K) * P_pred
    this.latP = (1 - latK) * latPPred;
    this.lngP = (1 - lngK) * lngPPred;

    return { lat: this.lat, lng: this.lng };
  }

  /**
   * Reset the filter state (useful when GPS signal is lost and regained)
   */
  reset() {
    this.lat = null;
    this.lng = null;
    this.latVelocity = 0;
    this.lngVelocity = 0;
    this.latP = 1;
    this.lngP = 1;
    this.lastTimestamp = null;
  }
}
