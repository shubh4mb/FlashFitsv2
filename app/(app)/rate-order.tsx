import { getReviewableItems, createReview } from "@/api/reviews";
import { ThemeTokens, Typography } from "@/constants/themes";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import Icon from "@/components/common/Icon";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface ReviewableItem {
  orderId: string;
  targetId: string;
  targetType: "merchant" | "rider" | "product";
  name?: string;
  image?: string;
}

export default function RateOrderScreen() {
  const { orderId, initialRating } = useLocalSearchParams<{ orderId: string; initialRating?: string }>();
  const router = useRouter();
  const { tokens } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const accentColor = tokens.cta.primary;

  const [items, setItems] = useState<ReviewableItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Form State
  const [rating, setRating] = useState<number>(() => {
    const num = Number(initialRating);
    return num >= 1 && num <= 5 ? num : 0;
  });
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchReviewable();
  }, [orderId]);

  const fetchReviewable = async () => {
    try {
      setLoading(true);
      const res = await getReviewableItems();
      const reviewable = res.reviewable || [];
      // Filter by current order
      const currentOrderItems = reviewable.filter(
        (item: ReviewableItem) => item.orderId === orderId
      );
      setItems(currentOrderItems);
    } catch (error) {
      console.error("Error fetching reviewable items", error);
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please grant camera roll permissions.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: 3 - images.length,
      quality: 0.8,
    });
    if (!result.canceled) {
      const uris = result.assets.map((asset) => asset.uri);
      setImages((prev) => [...prev, ...uris].slice(0, 3));
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const currentItem = items[currentIndex];

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert("Wait", "Please provide a star rating.");
      return;
    }
    if (!currentItem) return;

    try {
      setSubmitting(true);
      await createReview({
        targetId: currentItem.targetId,
        targetType: currentItem.targetType,
        orderId: currentItem.orderId,
        rating,
        title,
        comment,
      }, images);

      // Reset form
      setRating(0);
      setTitle("");
      setComment("");
      setImages([]);

      if (currentIndex < items.length - 1) {
        // Move to next item
        setCurrentIndex((prev) => prev + 1);
      } else {
        // Done rating all items
        Alert.alert("Success", "Thank you for your feedback!");
        router.back();
      }
    } catch (error: any) {
      console.error("Review Submit Error:", error?.response?.data || error);
      Alert.alert("Error", error?.response?.data?.message || "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={accentColor} />
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.doneText}>You have already rated this order!</Text>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: accentColor, marginTop: 20 }]}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go Back"
        >
          <Text style={styles.btnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const renderStars = () => {
    return (
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            onPress={() => setRating(star)}
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`${star} ${star === 1 ? 'star' : 'stars'}`}
            accessibilityState={{ selected: star <= rating }}
          >
            <Icon
              name="star"
              variant={star <= rating ? "filled" : "outline"}
              size={40}
              color={star <= rating ? tokens.status.warn : tokens.borderStrong}
              style={styles.starIcon}
            />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.surface }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Close rating screen"
        >
          <Icon name="close" size={24} color={tokens.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">Rate Your Experience</Text>
        <Text style={styles.headerSubtitle}>
          {currentIndex + 1} of {items.length}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.itemHeader}>
          {currentItem.targetType === "product" ? (
            <Icon name="shirt" size={32} color={accentColor} />
          ) : currentItem.targetType === "merchant" ? (
            <Icon name="storefront-outline" size={32} color={accentColor} />
          ) : (
            <Icon name="bike" size={32} color={accentColor} />
          )}
          <Text style={styles.itemType}>
            Rate the {currentItem.targetType.charAt(0).toUpperCase() + currentItem.targetType.slice(1)}
          </Text>
          {currentItem.name && <Text style={styles.itemName}>{currentItem.name}</Text>}
        </View>

        <View style={styles.formContainer}>
          {renderStars()}

          <Text style={styles.label}>Review Title (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Sum up your experience"
            placeholderTextColor={tokens.text.muted}
            accessibilityLabel="Review title (optional)"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Detailed Feedback (Optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Tell us more about it..."
            placeholderTextColor={tokens.text.muted}
            accessibilityLabel="Detailed feedback (optional)"
            multiline
            numberOfLines={4}
            value={comment}
            onChangeText={setComment}
            textAlignVertical="top"
          />

          <View style={styles.photoSection}>
            <Text style={styles.label}>Add Photos (Max 3)</Text>
            <View style={styles.photoRow}>
              {images.map((uri, index) => (
                <View key={index} style={styles.photoContainer}>
                  <Image
                    source={{ uri }}
                    style={styles.photo}
                    accessibilityLabel={`Uploaded review photo ${index + 1}`}
                  />
                  <TouchableOpacity
                    style={styles.removePhoto}
                    onPress={() => removeImage(index)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${index + 1}`}
                  >
                    <Icon name="close-circle" size={24} color={tokens.status.err} />
                  </TouchableOpacity>
                </View>
              ))}
              {images.length < 3 && (
                <TouchableOpacity
                  style={styles.addPhotoBtn}
                  onPress={pickImage}
                  accessibilityRole="button"
                  accessibilityLabel="Add review photo"
                >
                  <Icon name="camera" size={28} color={tokens.text.muted} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: accentColor }]}
          onPress={handleSubmit}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel={currentIndex < items.length - 1 ? "Submit and go to next rating" : "Submit review"}
          accessibilityState={{ disabled: submitting, busy: submitting }}
        >
          {submitting ? (
            <ActivityIndicator color={tokens.cta.onPrimary} />
          ) : (
            <Text style={styles.submitText}>
              {currentIndex < items.length - 1 ? "Submit & Next" : "Submit"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (t: ThemeTokens) =>
  StyleSheet.create({
    center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: t.surface },
    doneText: { fontSize: 18, fontFamily: Typography.fontFamily.semiBold, color: t.text.primary },
    btn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
    btnText: { color: t.cta.onPrimary, fontFamily: Typography.fontFamily.semiBold },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: t.border,
    },
    backBtn: { padding: 4 },
    headerTitle: { fontSize: 18, fontFamily: Typography.fontFamily.bold, color: t.text.primary },
    headerSubtitle: { fontSize: 14, fontFamily: Typography.fontFamily.medium, color: t.text.muted },
    scroll: { flexGrow: 1, padding: 20 },
    itemHeader: { alignItems: "center", marginBottom: 30, marginTop: 10 },
    itemType: { fontSize: 20, fontFamily: Typography.fontFamily.bold, color: t.text.primary, marginTop: 10 },
    itemName: { fontSize: 15, fontFamily: Typography.fontFamily.medium, color: t.text.muted, marginTop: 4, textAlign: "center" },
    formContainer: {},
    starsRow: { flexDirection: "row", justifyContent: "center", marginBottom: 30, gap: 10 },
    starIcon: { marginHorizontal: 4 },
    label: { fontSize: 14, fontFamily: Typography.fontFamily.semiBold, color: t.text.secondary, marginBottom: 8 },
    input: {
      backgroundColor: t.surfaceAlt,
      borderWidth: 1,
      borderColor: t.border,
      borderRadius: 12,
      padding: 12,
      fontSize: 15,
      fontFamily: Typography.fontFamily.regular,
      color: t.text.primary,
      marginBottom: 20,
    },
    textArea: { height: 100 },
    photoSection: { marginBottom: 20 },
    photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    photoContainer: { position: "relative" },
    photo: { width: 80, height: 80, borderRadius: 12 },
    removePhoto: { position: "absolute", top: -8, right: -8, backgroundColor: t.surface, borderRadius: 12 },
    addPhotoBtn: {
      width: 80,
      height: 80,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.borderStrong,
      borderStyle: "dashed",
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: t.surfaceAlt,
    },
    footer: { paddingHorizontal: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: t.border },
    submitBtn: { padding: 16, borderRadius: 12, alignItems: "center" },
    submitText: { color: t.cta.onPrimary, fontSize: 16, fontFamily: Typography.fontFamily.bold },
  });
