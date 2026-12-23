import { ScrollView } from "react-native-gesture-handler";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { styles } from "./styles";
import type { categoriesDataFromAPI } from "@/types/categories";
import { TALENT_CATEGORIES, type TalentCategory } from "@/constants/talentCategories";

type ServerCategory = Pick<categoriesDataFromAPI, "id" | "name">;

/** The backend id when a server category has the same name (so the category page loads it), else the key. */
export function categoryRouteId(categories: ServerCategory[], c: TalentCategory): string | number {
  const match = (categories || []).find((b) => {
    const n = String(b.name || "").trim().toLowerCase();
    return n === c.name.toLowerCase() || n === c.key;
  });
  return match?.id ?? c.key;
}

interface CategoriesCarouselProps {
  categories: ServerCategory[];
}

/** The fixed talent categories as one scrollable row of compact chips (icon + name). */
function CategoriesCarousel({ categories }: CategoriesCarouselProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Categories</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        nestedScrollEnabled
      >
        {/* "All" opens Search, where every category and reel can be browsed. */}
        <Pressable
          style={({ pressed }) => [styles.item, styles.itemOn, pressed && { opacity: 0.7 }]}
          onPress={() => router.push("/(main)/search" as any)}
          accessibilityRole="button"
          accessibilityLabel="All categories"
          testID="home-category-all"
        >
          <MaterialCommunityIcons name="view-grid-outline" size={16} color="#17100A" />
          <Text style={[styles.label, styles.labelOn]}>All</Text>
        </Pressable>
        {TALENT_CATEGORIES.map((c) => (
          <Pressable
            key={c.key}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
            onPress={() => router.push(`/(main)/category/${categoryRouteId(categories, c)}` as any)}
            accessibilityRole="button"
            accessibilityLabel={c.name}
          >
            <MaterialCommunityIcons name={c.icon} size={16} color="#F2B74A" />
            <Text style={styles.label} numberOfLines={1}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
export default CategoriesCarousel;
