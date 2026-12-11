import { fetchSearchSuggestions } from '@/api/products';
import Icon from '@/components/common/Icon';
import { ThemedText } from '@/components/common/themed-text';
import RecentlyViewedSection from '@/components/sections/RecentlyViewedSection';
import { ThemeTokens, Typography } from '@/constants/themes';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const RECENT_SEARCHES_KEY = '@flashfits_recent_searches';
const POPULAR_TAGS = ['Sneakers', 'Jeans', 'Summer Wear', 'Accessories', 'T-Shirts', 'Jackets', 'Perfumes', 'Belts'];
const SEASONAL_POPULAR_TAGS = ['Gifts under ₹999', 'Red dress', 'Party shirts', 'Family sets', 'Sneakers', 'Jackets'];
const DEBOUNCE_MS = 300;

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<{ text: string; type: string; id?: string; city?: string }[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const popularTags = isSeasonal ? SEASONAL_POPULAR_TAGS : POPULAR_TAGS;

  const inputRef = useRef<TextInput>(null);
  const debounceTimer = useRef<any>(null);

  useEffect(() => {
    loadRecentSearches();
    setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  const loadRecentSearches = async () => {
    try {
      const saved = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch (e) {
      console.error('Failed to load recent searches');
    }
  };

  const saveSearch = async (term: string) => {
    if (!term.trim()) return;
    const newSearches = [term, ...recentSearches.filter(s => s !== term)].slice(0, 5);
    setRecentSearches(newSearches);
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(newSearches));
  };

  const handleSearchNavigation = (term: string, entityId?: string, type?: string) => {
    if (!term.trim()) return;
    saveSearch(term.trim());
    setShowSuggestions(false);
    setSuggestions([]);

    const params: any = {};
    if (type === 'merchant' && entityId) {
      params.query = '';
      params.title = term.trim();
      params.merchantId = entityId;
    } else if (type === 'category' && entityId) {
      params.query = term.trim();
      params.title = term.trim();
      params.categoryId = entityId;
    } else {
      params.query = term.trim();
    }

    router.push({
      pathname: '/(app)/search-results',
      params
    } as any);
  };

  const onSearchSubmit = () => {
    handleSearchNavigation(query);
    Keyboard.dismiss();
  };

  const clearSearch = () => {
    setQuery('');
    setSuggestions([]);
    setShowSuggestions(false);
    inputRef.current?.focus();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  // Debounced suggestions fetch
  const handleTextChange = (text: string) => {
    setQuery(text);

    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (text.trim().length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    debounceTimer.current = setTimeout(async () => {
      try {
        const res = await fetchSearchSuggestions(text.trim());
        setSuggestions(res.suggestions || []);
        setShowSuggestions(true);
      } catch (error) {
        console.error('Suggestion error:', error);
      }
    }, DEBOUNCE_MS);
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'product': return 'pricetag-outline';
      case 'brand': return 'diamond-outline';
      case 'category': return 'grid-outline';
      case 'merchant': return 'storefront-outline';
      default: return 'search-outline';
    }
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Search Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Icon name="back" size={24} color={tokens.text.primary} />
        </TouchableOpacity>

        <View style={styles.searchContainer}>
          <Icon name="search" size={20} color={tokens.cta.primary} style={styles.searchIcon} />
          <TextInput
            ref={inputRef}
            style={styles.input}
            placeholder="Search products, stores..."
            placeholderTextColor={tokens.text.faint}
            value={query}
            onChangeText={handleTextChange}
            onSubmitEditing={onSearchSubmit}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={clearSearch} style={styles.clearButton}>
              <Ionicons name="close-circle" size={20} color={tokens.borderStrong} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Suggestions dropdown */}
      {showSuggestions && suggestions.length > 0 ? (
        <View style={styles.suggestionsContainer}>
          {suggestions.map((item, index) => (
            <TouchableOpacity
              key={`${item.text}-${index}`}
              style={styles.suggestionItem}
              onPress={() => handleSearchNavigation(item.text, item.id, item.type)}
            >
              <Ionicons
                name={getTypeIcon(item.type) as any}
                size={16}
                color={tokens.text.faint}
                style={{ marginRight: 12 }}
              />
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.suggestionText} numberOfLines={1}>{item.text}</Text>
                {item.city && (
                  <Text style={[styles.suggestionCity, { color: tokens.text.faint }]}>
                    {` (${item.city})`}
                  </Text>
                )}
              </View>
              <View style={[styles.suggestionBadge, { backgroundColor: tokens.brand.soft }]}>
                <Text style={[styles.suggestionBadgeText, { color: tokens.brand.deep }]}>
                  {item.type === 'merchant' ? 'shop' : item.type}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {recentSearches.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <ThemedText type="subtitle" style={styles.sectionTitle}>Recent Searches</ThemedText>
                <TouchableOpacity onPress={() => {
                  setRecentSearches([]);
                  AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
                }}>
                  <Text style={styles.clearAllText}>Clear All</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tagScrollContent}
                style={styles.tagScrollView}
              >
                {recentSearches.map((item) => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.tag, { backgroundColor: tokens.surfaceAlt }]}
                    onPress={() => handleSearchNavigation(item)}
                    activeOpacity={0.6}
                  >
                    <Icon name="clock" size={14} color={tokens.text.muted} style={{ marginRight: 6 }} />
                    <Text style={styles.tagText}>{item}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          <View style={[styles.section, { marginTop: 24 }]}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>Popular Searches</ThemedText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tagScrollContent}
              style={styles.tagScrollView}
            >
              {popularTags.map(tag => (
                <TouchableOpacity
                  key={tag}
                  style={styles.tag}
                  onPress={() => handleSearchNavigation(tag)}
                  activeOpacity={0.6}
                >
                  <Text style={styles.tagText}>{tag}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <RecentlyViewedSection />
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    backgroundColor: t.surface,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
    zIndex: 10,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surfaceAlt,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.bg,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: t.border,
  },
  searchIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: t.text.primary,
    fontFamily: Typography.fontFamily.medium,
    paddingVertical: 8,
  },
  clearButton: {
    padding: 6,
  },
  suggestionsContainer: {
    flex: 1,
    backgroundColor: t.surface,
    paddingTop: 8,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: t.surfaceAlt,
  },
  suggestionText: {
    fontSize: 15,
    color: t.text.primary,
    fontFamily: Typography.fontFamily.medium,
  },
  suggestionCity: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.regular,
    marginLeft: 2,
  },
  suggestionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginLeft: 8,
  },
  suggestionBadgeText: {
    fontSize: 10,
    fontFamily: Typography.fontFamily.bold,
    textTransform: 'capitalize',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: Typography.fontFamily.serifBold,
    color: t.text.primary,
  },
  clearAllText: {
    fontSize: 13,
    color: t.accent.primary,
    fontFamily: Typography.fontFamily.bold,
  },
  tagScrollView: {
    marginHorizontal: -20,
    marginTop: 12,
  },
  tagScrollContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  tag: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: t.surface,
    borderWidth: 1,
    borderColor: t.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tagText: {
    fontSize: 13,
    fontFamily: Typography.fontFamily.medium,
    color: t.text.secondary,
  },
});
