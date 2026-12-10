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

/** The fixed talent categories as one scrollable row. */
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
        {TALENT_CATEGORIES.map((c) => (
          <Pressable
            key={c.key}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
            onPress={() => router.push(`/(main)/category/${categoryRouteId(categories, c)}` as any)}
            accessibilityRole="button"
            accessibilityLabel={c.name}
          >
            <View style={styles.circle}>
              <MaterialCommunityIcons name={c.icon} size={26} color="#EC9A15" />
            </View>
            <Text style={styles.label} numberOfLines={2}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
export default CategoriesCarousel;
