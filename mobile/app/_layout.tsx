import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments, ThemeProvider, DarkTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ChatProvider } from '@/lib/chat-context';
import { supabase } from '@/lib/supabase';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

function AppNavigator() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const currentRoot = segments[0];

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      if (currentRoot === 'onboarding') router.replace('/(tabs)/profile');
      return;
    }

    let active = true;
    supabase
      .from('xedruo_identity')
      .select('xedruo_id,phone_e164')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(
        ({ data, error }) => {
          if (!active) return;
          if (error) {
            console.warn('Could not check shared Xedruo identity:', error.message);
            return;
          }
          const complete = Boolean(data?.xedruo_id && data?.phone_e164);
          if (!complete && currentRoot !== 'onboarding') router.replace('/onboarding');
          if (complete && currentRoot === 'onboarding') router.replace('/(tabs)');
        },
        (error: unknown) => {
          console.warn('Xedruo identity check failed:', error);
        },
      );

    return () => { active = false; };
  }, [ready, user?.id, currentRoot, router]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#09090B' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="onboarding" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={DarkTheme}>
        <AuthProvider>
          <ChatProvider>
            <StatusBar style="light" />
            <AppNavigator />
          </ChatProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
