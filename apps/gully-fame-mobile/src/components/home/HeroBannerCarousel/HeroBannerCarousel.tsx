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
import { resolveMediaUrl } from "@/utils/mediaUrl";

const HERO_IMAGE = require("@assets/images/carousel1.png");

/** A banner from the admin panel (App Content > Home banners), as user/homeScreen returns it. */
export interface AdminBanner {
  id?: string | number;
  _id?: string;
  title?: string;
  subtitle?: string;
  image?: string;
  /** The admin panel stores the picture under `banner`. */
  banner?: string;
  isActive?: boolean;
}

type Slide =
  | { kind: "banner"; key: string; title: string; subtitle: string; image: string }
  | { kind: "category"; key: string; category: (typeof TALENT_CATEGORIES)[number] };

/**
 * Admin banners first (newest content the team wants seen), then one card per talent category.
 * Category cards open that category; banners have no link yet (BACKEND_CHANGES.md G).
 */
const HeroBannerCarousel = ({
  categories = [],
  banners = [],
}: {
  categories?: Pick<categoriesDataFromAPI, "id" | "name">[];
  banners?: AdminBanner[];
}) => {
  const slides: Slide[] = [
    ...banners.flatMap((b, i): Slide[] => {
      const image = resolveMediaUrl(b.image || b.banner || "");
      if (!image || b.isActive === false) return [];
      return [{ kind: "banner", key: `banner-${b.id ?? b._id ?? i}`, title: b.title || "", subtitle: b.subtitle || "", image }];
    }),
    ...TALENT_CATEGORIES.map((c): Slide => ({ kind: "category", key: c.key, category: c })),
  ];
  const { width } = useWindowDimensions();
  const cardWidth = width - HERO_SIDE * 2;
  const step = cardWidth + HERO_GAP;
  const scrollRef = useRef<ScrollView | null>(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const touching = useRef(false);

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(slides.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
    indexRef.current = i;
    setIndex(i);
  };

  // Moves on by itself every 5 s while Home is visible and the user isn't swiping.
  const active = useScreenActive();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      if (touching.current) return;
      const next = (indexRef.current + 1) % slides.length;
      indexRef.current = next;
      setIndex(next);
      scrollRef.current?.scrollTo({ x: next * step, animated: next !== 0 });
    }, 5000);
    return () => clearInterval(id);
  }, [active, step, slides.length]);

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
        {slides.map((slide) =>
          slide.kind === "banner" ? (
            <View key={slide.key} style={[styles.card, { width: cardWidth }]} accessibilityLabel={slide.title || "Banner"}>
              <Image source={{ uri: slide.image }} style={styles.image} />
              {slide.title || slide.subtitle ? (
                <>
                  <LinearGradient
                    colors={["rgba(20,13,8,0.2)", "rgba(20,13,8,0.8)"]}
                    locations={[0.45, 1]}
                    style={styles.shade}
                    pointerEvents="none"
                  />
                  <View style={styles.text}>
                    {slide.title ? <Text style={styles.title}>{slide.title}</Text> : null}
                    {slide.subtitle ? (
                      <Text style={styles.body} numberOfLines={2}>
                        {slide.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </>
              ) : null}
            </View>
          ) : (
            <Pressable
              key={slide.key}
              style={[styles.card, { width: cardWidth }]}
              onPress={() => router.push(`/(main)/category/${categoryRouteId(categories, slide.category)}` as any)}
              accessibilityRole="button"
              accessibilityLabel={`${slide.category.name}. ${slide.category.tagline}`}
            >
              <Image source={HERO_IMAGE} style={styles.image} />
              <LinearGradient
                colors={["rgba(20,13,8,0.35)", "rgba(20,13,8,0.55)", "rgba(20,13,8,0.85)"]}
                locations={[0, 0.5, 1]}
                style={styles.shade}
                pointerEvents="none"
              />
              <View style={styles.text}>
                <Text style={styles.kicker}>{slide.category.tagline}</Text>
                <Text style={styles.title}>{slide.category.name}</Text>
                <Text style={styles.body} numberOfLines={2}>
                  {slide.category.description}
                </Text>
              </View>
            </Pressable>
          )
        )}
      </ScrollView>
      <View style={styles.dots}>
        {slides.map((slide, i) => (
          <View key={slide.key} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
};

export default HeroBannerCarousel;
