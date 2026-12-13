import { Stack } from 'expo-router';
import { View } from 'react-native';
import { GenderProvider } from '@/context/GenderContext';
import AddressSelectorModal from '@/components/common/AddressSelectorModal';

export default function AppLayout() {
  return (
    <GenderProvider>
      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="search-results" options={{ headerShown: false }} />
          <Stack.Screen name="recently-viewed" options={{ headerShown: false }} />
        </Stack>
        <AddressSelectorModal />
      </View>
    </GenderProvider>
  );
}
