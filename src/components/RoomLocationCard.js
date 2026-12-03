import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Modal,
  ScrollView,
} from "react-native";
import BuildingIcon from "./BuildingIcon";
import { IconPin, IconArrowRight } from "./icons/index";

const { height: H } = Dimensions.get("window");
const GREEN = "#00C853";
const GOLD = "#FFC107";

/**
 * RoomLocationCard
 *
 * Shows room location information before starting navigation.
 * Handles single or multiple room locations.
 *
 * Props:
 *   visible        {boolean}
 *   rooms          {Array<RoomEntry>}  - Array of room entries to display
 *   onClose        {() => void}
 *   onGetDirections {(roomEntry, building) => void} - Called when user clicks "Get Directions"
 */
export default function RoomLocationCard({ visible, rooms, onClose, onGetDirections }) {
  const slideAnim = useRef(new Animated.Value(H)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 70,
          friction: 12,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: H,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible || !rooms || rooms.length === 0) return null;

  const isMultipleLocations = rooms.length > 1;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Backdrop */}
      <Animated.View style={[s.backdrop, { opacity: fadeAnim }]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />
      </Animated.View>

      {/* Card Container */}
      <Animated.View
        style={[
          s.cardContainer,
          {
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        {/* Header */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <View style={s.locationIconWrap}>
              <IconPin size={18} color={GOLD} />
            </View>
            <View style={s.headerText}>
              <Text style={s.headerTitle}>
                {rooms[0].room}
              </Text>
              {isMultipleLocations && (
                <Text style={s.headerSubtitle}>
                  {rooms.length} locations available
                </Text>
              )}
            </View>
          </View>
          <TouchableOpacity onPress={onClose} style={s.closeBtn}>
            <Text style={s.closeBtnText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Location Cards */}
        <ScrollView
          style={s.scrollView}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {rooms.map((room, index) => (
            <LocationItem
              key={room.id}
              room={room}
              onGetDirections={onGetDirections}
              isFirst={index === 0}
            />
          ))}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/**
 * LocationItem - Individual room location card
 */
function LocationItem({ room, onGetDirections, isFirst }) {
  return (
    <View style={[s.locationCard, isFirst && s.locationCardFirst]}>
      {/* Building Icon */}
      <View
        style={[
          s.buildingIconWrap,
          { backgroundColor: (room.buildingColor ?? "#1a3a1a") + "44" },
        ]}
      >
        <BuildingIcon iconKey={room.buildingIcon} size={24} color={GREEN} />
      </View>

      {/* Location Info */}
      <View style={s.locationInfo}>
        <Text style={s.buildingName}>{room.buildingName}</Text>
        <View style={s.floorRow}>
          <View style={s.floorBadge}>
            <Text style={s.floorBadgeText}>{room.floorLabel}</Text>
          </View>
          <Text style={s.floorText}>{room.floor}</Text>
        </View>
        {room.roomNumber && (
          <Text style={s.roomNumber}>Room {room.roomNumber}</Text>
        )}
      </View>

      {/* Get Directions Button */}
      <TouchableOpacity
        style={s.directionsBtn}
        onPress={() => onGetDirections(room)}
        activeOpacity={0.8}
      >
        <Text style={s.directionsBtnText}>Get Directions</Text>
        <IconArrowRight size={14} color="#071209" />
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.75)",
  },
  cardContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: H * 0.7,
    backgroundColor: "#0d1a10",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(0,200,83,0.2)",
    paddingTop: 20,
    paddingBottom: 24,
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  headerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  locationIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,193,7,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#f0e8c0",
    letterSpacing: 0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255,193,7,0.6)",
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: {
    fontSize: 16,
    color: "rgba(255,255,255,0.5)",
    fontWeight: "700",
  },

  // Scroll View
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 12,
  },

  // Location Card
  locationCard: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(0,200,83,0.15)",
    padding: 16,
    gap: 14,
  },
  locationCardFirst: {
    borderColor: "rgba(0,200,83,0.3)",
    backgroundColor: "rgba(0,200,83,0.05)",
  },
  buildingIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  locationInfo: {
    gap: 6,
  },
  buildingName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#e0e8e0",
    letterSpacing: 0.2,
  },
  floorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  floorBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "rgba(0,200,83,0.15)",
    borderWidth: 1,
    borderColor: "rgba(0,200,83,0.3)",
  },
  floorBadgeText: {
    fontSize: 11,
    fontWeight: "900",
    color: GREEN,
    letterSpacing: 0.5,
  },
  floorText: {
    fontSize: 13,
    fontWeight: "600",
    color: "rgba(255,255,255,0.5)",
  },
  roomNumber: {
    fontSize: 12,
    fontWeight: "600",
    color: "rgba(255,193,7,0.6)",
  },

  // Directions Button
  directionsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: GREEN,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    shadowColor: GREEN,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  directionsBtnText: {
    fontSize: 15,
    fontWeight: "900",
    color: "#071209",
    letterSpacing: 0.5,
  },
});
