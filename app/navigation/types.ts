import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Home: undefined;
  ModelSetup: undefined;
  ModelManager: undefined;
  LiveListening: undefined;
  ConversationDetail: { conversationUuid: string };
  History: undefined;
  Settings: undefined;
  Licenses: undefined;
};

export type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
