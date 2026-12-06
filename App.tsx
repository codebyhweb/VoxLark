import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ListeningProvider } from './app/context/ListeningProvider';
import { ModelsProvider } from './app/context/ModelsProvider';
import { SettingsProvider } from './app/context/SettingsProvider';
import { RootNavigator } from './app/navigation/RootNavigator';
import { palette } from './app/constants/theme';

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <View style={styles.root}>
          <StatusBar style="light" />
          <SettingsProvider>
            <ModelsProvider>
              <ListeningProvider>
                <RootNavigator />
              </ListeningProvider>
            </ModelsProvider>
          </SettingsProvider>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
});
