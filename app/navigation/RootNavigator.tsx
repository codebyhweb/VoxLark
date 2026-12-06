import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';

import { palette } from '../constants/theme';
import { useSettings } from '../context/SettingsProvider';
import { ConversationDetailScreen } from '../screens/ConversationDetailScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { LicensesScreen } from '../screens/LicensesScreen';
import { LiveListeningScreen } from '../screens/LiveListeningScreen';
import { ModelManagerScreen } from '../screens/ModelManagerScreen';
import { ModelSetupScreen } from '../screens/ModelSetupScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SplashScreen } from '../screens/SplashScreen';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: palette.bg,
    card: palette.bgElevated,
    text: palette.text,
    border: palette.border,
    primary: palette.green,
  },
};

const MIN_SPLASH_MS = 900;

export function RootNavigator() {
  const { ready, settings, update } = useSettings();
  const [splashElapsed, setSplashElapsed] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSplashElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(id);
  }, []);

  if (!splashElapsed || !ready) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bg },
          animation: 'slide_from_right',
        }}
        initialRouteName={settings.onboardingComplete ? 'Home' : 'Onboarding'}
      >
        <Stack.Screen name="Onboarding">
          {(props) => (
            <OnboardingScreen
              {...props}
              onDone={() => update('onboardingComplete', true).catch(() => undefined)}
              onSkip={() => update('onboardingComplete', true).catch(() => undefined)}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="ModelSetup" component={ModelSetupScreen} />
        <Stack.Screen name="ModelManager" component={ModelManagerScreen} />
        <Stack.Screen name="LiveListening" component={LiveListeningScreen} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="ConversationDetail" component={ConversationDetailScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Licenses" component={LicensesScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
