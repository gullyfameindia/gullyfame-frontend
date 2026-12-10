import { useEffect, useRef, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { styles, HERO_GAP, HERO_SIDE } from "./styles";
import { TALENT_CATEGORIES } from "@/constants/talentCategories";
import { useScreenActive } from "@/hooks/useScreenActive";
import type { categoriesDataFromAPI } from "@/types/categories";
import { categoryRouteId } from "../CategoriesCarousel/CategoriesCarousel";

const HERO_IMAGE = require("@assets/images/carousel1.png");

/** One swipeable card per talent category; tapping a card opens that category. */
const HeroBannerCarousel = ({ categories = [] }: { categories?: Pick<categoriesDataFromAPI, "id" | "name">[] }) => {
  const { width } = useWindowDimensions();
  const cardWidth = width - HERO_SIDE * 2;
  const step = cardWidth + HERO_GAP;
  const scrollRef = useRef<ScrollView | null>(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const touching = useRef(false);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(TALENT_CATEGORIES.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
    indexRef.current = i;
    setIndex(i);
  };

  // Moves on by itself every 5 s while Home is visible and the user isn't swiping.
  const active = useScreenActive();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      if (touching.current) return;
      const next = (indexRef.current + 1) % TALENT_CATEGORIES.length;
      indexRef.current = next;
      setIndex(next);
      scrollRef.current?.scrollTo({ x: next * step, animated: next !== 0 });
    }, 5000);
    return () => clearInterval(id);
  }, [active, step]);

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: HERO_SIDE, gap: HERO_GAP }}
        onScrollBeginDrag={() => (touching.current = true)}
        onScrollEndDrag={() => (touching.current = false)}
        onMomentumScrollEnd={onScrollEnd}
      >
        {TALENT_CATEGORIES.map((c) => (
          <Pressable
            key={c.key}
            style={[styles.card, { width: cardWidth }]}
            onPress={() => router.push(`/(main)/category/${categoryRouteId(categories, c)}` as any)}
            accessibilityRole="button"
            accessibilityLabel={`${c.name}. ${c.tagline}`}
          >
            <Image source={HERO_IMAGE} style={styles.image} />
            <LinearGradient
              colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.85)"]}
              locations={[0.2, 0.6, 1]}
              style={styles.shade}
              pointerEvents="none"
            />
            <View style={styles.text}>
              <Text style={styles.kicker}>{c.tagline}</Text>
              <Text style={styles.title}>{c.name}</Text>
              <Text style={styles.body} numberOfLines={2}>
                {c.description}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {TALENT_CATEGORIES.map((c, i) => (
          <View key={c.key} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
};

export default HeroBannerCarousel;
