import { Stack } from 'expo-router';
import { View } from 'react-native';
import { GenderProvider } from '@/context/GenderContext';
import { useTheme } from '@/context/ThemeContext';
import AddressSelectorModal from '@/components/common/AddressSelectorModal';

export default function AppLayout() {
  const { tokens } = useTheme();
  return (
    <GenderProvider>
      <View style={{ flex: 1, backgroundColor: tokens.bg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: tokens.bg },
            freezeOnBlur: false,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="search-results" options={{ headerShown: false }} />
          <Stack.Screen name="recently-viewed" options={{ headerShown: false }} />
        </Stack>
        <AddressSelectorModal />
      </View>
    </GenderProvider>
  );
}
