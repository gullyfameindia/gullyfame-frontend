import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { appBrandingService } from "../api/services/appBrandingService";
import { BRAND_LOGO } from "../constants/brand";

// The last logo and splash images the admin panel served, kept on the phone so the next launch
// (and an offline one) shows them straight away instead of flashing the built-in logo first.
const LOGO_CACHE_KEY = "branding:logoUrl";
const SPLASH_CACHE_KEY = "branding:splashImages";

interface BrandingContextType {
  logoUrl: string | null;
  splashImages: string[];
  isLoading: boolean;
  imagesPreloaded: boolean;
}

const BrandingContext = createContext<BrandingContextType>({
  logoUrl: null,
  splashImages: [],
  isLoading: true,
  imagesPreloaded: false,
});

export const useBranding = () => useContext(BrandingContext);

/**
 * The logo to show anywhere in the app: the one uploaded in the admin panel (App Content -> App Logo),
 * or the built-in assets/images/brand/logo.png when none is set. Render it with resizeMode="contain",
 * since an uploaded logo can have any shape.
 */
export const useBrandLogo = (): ImageSourcePropType => {
  const { logoUrl } = useContext(BrandingContext);
  return logoUrl ? { uri: logoUrl } : BRAND_LOGO;
};

interface BrandingProviderProps {
  children: ReactNode;
}

export const BrandingProvider: React.FC<BrandingProviderProps> = ({ children }) => {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [splashImages, setSplashImages] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [imagesPreloaded, setImagesPreloaded] = useState(false);
  const hasFetched = useRef(false);

  useEffect(() => {
    if (hasFetched.current) {
      return;
    }

    const initFetch = async () => {
      try {
        // Logo and splash are public endpoints, so no login is needed.
        hasFetched.current = true;

        try {
          const [[, cachedLogo], [, cachedSplash]] = await AsyncStorage.multiGet([LOGO_CACHE_KEY, SPLASH_CACHE_KEY]);
          if (cachedLogo) setLogoUrl(cachedLogo);
          const cachedImages = cachedSplash ? JSON.parse(cachedSplash) : [];
          if (Array.isArray(cachedImages) && cachedImages.length) setSplashImages(cachedImages);
        } catch { /* no cache yet */ }

        const fetchBrandingAssets = async () => {
          try {

            const [logoResult, splashResult] = await Promise.all([
              appBrandingService.getLogo(),
              appBrandingService.getSplash(),
            ]);

            // Logo and splash are handled independently so a bad logo value never drops the splash images.
            // A successful answer is the truth: a logo removed in the admin panel goes back to the
            // built-in one. A failed request (offline) keeps whatever was cached.
            if (logoResult.success) {
              const logo = logoResult.data?.logoUrl;
              // React Native's Image cannot draw SVG, so an SVG upload falls back to the built-in logo.
              const usable = typeof logo === "string" && logo && !logo.toLowerCase().endsWith(".svg") ? logo : null;
              setLogoUrl(usable);
              if (usable) {
                Image.prefetch(usable).catch(() => false);
                AsyncStorage.setItem(LOGO_CACHE_KEY, usable).catch(() => {});
              } else {
                AsyncStorage.removeItem(LOGO_CACHE_KEY).catch(() => {});
              }
            }

            if (splashResult.success && splashResult.data) {
              const splashData = splashResult.data;
              let images: string[] = [];

              images = Array.isArray(splashData.images) ? splashData.images : [];
              setSplashImages(images);
              if (images.length > 0) {
                AsyncStorage.setItem(SPLASH_CACHE_KEY, JSON.stringify(images)).catch(() => {});
              } else {
                AsyncStorage.removeItem(SPLASH_CACHE_KEY).catch(() => {});
              }

              if (images.length > 0) {

                const preloadPromises = images.filter(Boolean).map((imageUrl) =>
                  Image.prefetch(imageUrl)
                    .then(() => {
                      return true;
                    })
                    .catch((error) => {
                      return false;
                    })
                );

                await Promise.all(preloadPromises);
                setImagesPreloaded(true);
              }
            }
          } catch { /* intentionally ignored */
          } finally {
            setIsLoading(false);
          }
        };

        await fetchBrandingAssets();
      } catch {
        setIsLoading(false);
      }
    };

    initFetch();
  }, []);

  return (
    <BrandingContext.Provider value={{ logoUrl, splashImages, isLoading, imagesPreloaded }}>
      {children}
    </BrandingContext.Provider>
  );
};
