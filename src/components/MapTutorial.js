// ─────────────────────────────────────────────────────────────────────────────
// WAYFINDER — Map Screen Tutorial
//
// Shown once when the user opens the Campus Map for the first time.
// A 4-step walkthrough of the MapScreen features (tap buildings, search,
// Ask AI voice button, and bottom destinations drawer).
// Persisted via AsyncStorage — can be replayed from Settings.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { t } from "../constants/i18n";

const { width: W, height: H } = Dimensions.get("window");
const GREEN   = "#00C853";
const STORAGE = "wayfinder_map_tutorial_v1";

const STEPS = [
  {
    title: "Interactive Campus Map",
    body:  "Explore the SACLI campus satellite map. Tap any building outline on the map to view its photo, facilities, floors, and start AR navigation.",
    hint:  "The GPS chip at the top-left shows your live signal quality.",
    anchor: null,
  },
  {
    title: "Search Buildings & Rooms",
    body:  "Tap the search bar at the top to find any building, office, clinic, or room by name.",
    hint:  "Searching for a room also highlights which floor it is on.",
    anchor: "search",
  },
  {
    title: "Ask AI by Voice",
    body:  "Tap the mic button on the right to speak your destination in English or Filipino (for example, \"Where is the Registrar?\").",
    hint:  "Works with cloud AI online and falls back to offline keyword matching.",
    anchor: "voice",
  },
  {
    title: "Swipe Up & Start AR",
    body:  "Swipe up the bottom panel for Quick Destinations and the full building list. Once a building is selected, tap Navigate Here to launch 3D AR guidance.",
    hint:  "Tap the red clear-route button anytime to remove a drawn path.",
    anchor: "panel",
  },
];

export default function MapTutorial({ lang = "en" }) {
  const [visible, setVisible] = useState(null);
  const [step,    setStep]    = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE).then((val) => {
      setVisible(val !== "true");
    });
  }, []);

  async function dismiss() {
    await AsyncStorage.setItem(STORAGE, "true");
    setVisible(false);
  }

  const current = STEPS[step];
  const isLast  = step === STEPS.length - 1;

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent>
      <View style={s.backdrop}>
        <View style={s.overlayRegion} pointerEvents="none">
          {current.anchor === "search" && (
            <View style={s.searchHighlight}>
              <View style={s.pillRing} />
              <Text style={s.anchorLabel}>↑ Search buildings or rooms</Text>
            </View>
          )}

          {current.anchor === "voice" && (
            <View style={s.voiceHighlight}>
              <View style={s.circleRing} />
              <Text style={s.anchorLabel}>Ask AI Mic</Text>
            </View>
          )}

          {current.anchor === "panel" && (
            <View style={s.panelHighlight}>
              <Text style={s.anchorLabel}>↓ Swipe up for Quick Destinations</Text>
            </View>
          )}
        </View>

        <View style={s.card}>
          <View style={s.dotsRow}>
            {STEPS.map((_, i) => (
              <View key={i} style={[s.dot, i === step && s.dotActive]} />
            ))}
          </View>

          <Text style={s.title}>{current.title}</Text>
          <Text style={s.body}>{current.body}</Text>

          {current.hint && (
            <View style={s.hintBox}>
              <Text style={s.hintText}>* {current.hint}</Text>
            </View>
          )}

          <View style={s.btnRow}>
            {step > 0 ? (
              <TouchableOpacity
                style={s.btnBack}
                onPress={() => setStep((s) => s - 1)}
                activeOpacity={0.7}
              >
                <Text style={s.btnBackText}>{t("tutorial.back", lang)}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={s.btnSkip} onPress={dismiss} activeOpacity={0.7}>
                <Text style={s.btnSkipText}>{t("tutorial.skip", lang)}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={s.btnNext}
              onPress={isLast ? dismiss : () => setStep((s) => s + 1)}
              activeOpacity={0.85}
            >
              <Text style={s.btnNextText}>
                {isLast ? t("tutorial.gotIt", lang) : t("tutorial.next", lang)}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  overlayRegion: {
    width: W,
    height: H,
    position: "relative",
  },
  searchHighlight: {
    position: "absolute",
    top: Platform.OS === "android" ? 42 : 52,
    left: 60,
    right: 16,
    alignItems: "center",
    gap: 8,
  },
  pillRing: {
    width: "100%",
    height: 46,
    borderRadius: 23,
    borderWidth: 2.5,
    borderColor: GREEN,
    backgroundColor: "rgba(0,200,83,0.1)",
  },
  voiceHighlight: {
    position: "absolute",
    bottom: 295,
    right: 12,
    alignItems: "center",
    gap: 6,
  },
  circleRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2.5,
    borderColor: GREEN,
    backgroundColor: "rgba(0,200,83,0.12)",
  },
  panelHighlight: {
    position: "absolute",
    bottom: 280,
    left: 24,
    right: 24,
    alignItems: "center",
  },
  anchorLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: GREEN,
    textAlign: "center",
  },
  card: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#0d1a10",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(0,200,83,0.25)",
    padding: 22,
    paddingBottom: Platform.OS === "android" ? 28 : 36,
    gap: 12,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(0,200,83,0.2)",
  },
  dotActive: {
    backgroundColor: GREEN,
    width: 18,
  },
  title: {
    fontSize: 19,
    fontWeight: "900",
    color: "#ffffff",
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    color: "rgba(255,255,255,0.75)",
    lineHeight: 22,
    textAlign: "center",
  },
  hintBox: {
    backgroundColor: "rgba(0,200,83,0.08)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(0,200,83,0.2)",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  hintText: {
    fontSize: 12,
    color: "rgba(255,255,255,0.5)",
    lineHeight: 18,
    textAlign: "center",
  },
  btnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  btnSkip: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
  },
  btnSkipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "rgba(255,255,255,0.3)",
  },
  btnBack: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
  },
  btnBackText: {
    fontSize: 13,
    fontWeight: "700",
    color: "rgba(255,255,255,0.4)",
  },
  btnNext: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 999,
    backgroundColor: GREEN,
    alignItems: "center",
  },
  btnNextText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#071209",
  },
});
