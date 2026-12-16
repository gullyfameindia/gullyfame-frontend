import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { CAPTURE_ORANGE, iconShadow } from "./theme";

export type RailFlashMode = "off" | "on" | "torch" | "auto";

interface ToolRailProps {
  top: number;
  maxDuration: number;
  countdown: number;
  speed: number;
  flash: RailFlashMode;
  hasSound: boolean;
  hasEffect: boolean;
  /** Recording quality, e.g. "HD" or "4K", and frame rate. */
  quality: string;
  frameRate: number;
  onQuality: () => void;
  showFlash: boolean;
  disabled?: boolean;
  onSound: () => void;
  onDuration: () => void;
  onTimer: () => void;
  /** Omitted when the admin turned filters off: the Effects button is hidden. */
  onEffects?: () => void;
  onSpeed: () => void;
  onFlash: () => void;
}

interface RailButtonProps {
  label?: string;
  active?: boolean;
  onPress: () => void;
  children: React.ReactNode;
  accessibilityLabel: string;
}

const RailButton: React.FC<RailButtonProps> = ({ label, active, onPress, children, accessibilityLabel }) => (
  <TouchableOpacity style={styles.button} onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
    <View style={styles.iconBox}>{children}</View>
    {!!label && <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>}
  </TouchableOpacity>
);

const ToolRail: React.FC<ToolRailProps> = ({
  top,
  maxDuration,
  countdown,
  speed,
  flash,
  hasSound,
  hasEffect,
  quality,
  frameRate,
  onQuality,
  showFlash,
  disabled,
  onSound,
  onDuration,
  onTimer,
  onEffects,
  onSpeed,
  onFlash,
}) => {
  const [expanded, setExpanded] = useState(false);
  const color = (active: boolean) => (active ? CAPTURE_ORANGE : "#fff");

  const qualityChanged = quality !== "HD" || frameRate !== 30;
  const flashIcon = flash === "off" ? "flash-off" : flash === "torch" ? "flashlight" : "flash";

  return (
    <View style={[styles.rail, { top }, disabled && styles.disabled]} pointerEvents={disabled ? "none" : "box-none"}>
      <RailButton onPress={onSound} active={hasSound} label="Sound" accessibilityLabel="Add sound">
        <MaterialCommunityIcons name="music-note-plus" size={ICON} color={color(hasSound)} style={iconShadow} />
      </RailButton>

      <RailButton onPress={onDuration} label="Length" accessibilityLabel={`Max length ${maxDuration} seconds`}>
        <View style={styles.badgeRound}>
          <Text style={styles.badgeText}>{maxDuration}</Text>
        </View>
      </RailButton>

      <RailButton
        onPress={onQuality}
        active={qualityChanged}
        label={`${frameRate} fps`}
        accessibilityLabel={`Video quality ${quality}, ${frameRate} frames per second`}
      >
        <View style={[styles.badgeRect, qualityChanged && styles.badgeOn]}>
          <Text style={[styles.badgeText, qualityChanged && styles.badgeTextOn]}>{quality}</Text>
        </View>
      </RailButton>

      <RailButton onPress={onTimer} active={countdown > 0} label={countdown > 0 ? `${countdown}s` : "Timer"} accessibilityLabel="Countdown timer">
        <MaterialCommunityIcons name="timer-outline" size={ICON} color={color(countdown > 0)} style={iconShadow} />
      </RailButton>

      {onEffects && (
        <RailButton onPress={onEffects} active={hasEffect} label="Effects" accessibilityLabel="Effects">
          <MaterialCommunityIcons name="face-man-shimmer-outline" size={ICON} color={color(hasEffect)} style={iconShadow} />
        </RailButton>
      )}

      {expanded && (
        <>
          <RailButton onPress={onSpeed} active={speed !== 1} label={speed !== 1 ? `${speed}x` : "Speed"} accessibilityLabel="Speed">
            <MaterialCommunityIcons name="speedometer" size={ICON} color={color(speed !== 1)} style={iconShadow} />
          </RailButton>
          {showFlash && (
            <RailButton onPress={onFlash} active={flash !== "off"} label="Flash" accessibilityLabel={`Flash ${flash}`}>
              <MaterialCommunityIcons name={flashIcon} size={ICON} color={color(flash !== "off")} style={iconShadow} />
            </RailButton>
          )}
        </>
      )}

      <RailButton
        onPress={() => setExpanded((v) => !v)}
        label={expanded ? "Less" : "More"}
        accessibilityLabel={expanded ? "Show fewer tools" : "Show more tools"}
      >
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={22} color="#fff" style={iconShadow} />
      </RailButton>
    </View>
  );
};

const ICON = 26;

const styles = StyleSheet.create({
  rail: { position: "absolute", right: 8, alignItems: "center", gap: 12, zIndex: 40 },
  disabled: { opacity: 0.3 },
  button: { width: 56, alignItems: "center" },
  // Every icon sits in the same 28-high box so the labels line up.
  iconBox: { height: 28, alignItems: "center", justifyContent: "center" },
  label: { color: "#fff", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 3, ...iconShadow },
  labelActive: { color: CAPTURE_ORANGE, fontFamily: "Inter_600SemiBold" },
  badgeRound: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRect: {
    minWidth: 30,
    height: 22,
    paddingHorizontal: 4,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeOn: { borderColor: CAPTURE_ORANGE },
  badgeText: { color: "#fff", fontSize: 11, fontFamily: "Inter_700Bold" },
  badgeTextOn: { color: CAPTURE_ORANGE },
});

export default ToolRail;
