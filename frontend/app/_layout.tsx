import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, ActivityIndicator, View } from "react-native";
import { useAuthStore } from "../store/useAuthStore";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

export default function RootLayout() {
  const { bootStrapCheckAuth } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const segments = useSegments();

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const hasBootstrapped = useRef(false);

  // Runs exactly once, no matter how many times segments changes.
  useEffect(() => {
    if (hasBootstrapped.current) return;
    hasBootstrapped.current = true;

    (async () => {
      const userLogin = await bootStrapCheckAuth();
      setIsLoggedIn(!!userLogin);
      setIsCheckingAuth(false);
    })();
  }, [bootStrapCheckAuth]);

  // Handles redirects on navigation, using the cached auth result —
  // does NOT call bootStrapCheckAuth again.
  useEffect(() => {
    if (isCheckingAuth) return; // wait for the one-time bootstrap to finish

    requestAnimationFrame(() => {
      const inTabsGroup = (segments[0] as string) === "(tabs)";
      const inAuthGroup = (segments[0] as string) === "(auth)";

      if (!isLoggedIn) {
        if (!inAuthGroup) {
          router.replace("/(auth)/signup" as any);
        }
      } else {
        if (!inTabsGroup) {
          router.replace("/(tabs)/home" as any);
        }
      }
    });
  }, [isCheckingAuth, isLoggedIn, segments, router]);

  return (
    <SafeAreaView style={[styles.safeArea, { paddingBottom: insets.bottom }]}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      {isCheckingAuth && (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#fff",
  },
  loaderContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 255, 255, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
});