import { AntDesign, Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import {
  emailLogin,
  registerSendOtp,
  googleLogin,
  appleLogin,
  forgotPasswordSendOtp,
  resetPasswordWithOtp
} from "../../api/auth";
import logo from "../../assets/images/logo/logo.png";
import Icon from "../common/Icon";
import { ThemeTokens } from "../../constants/themes";
import { useAuth } from "../../context/AuthContext";
import { useTheme, useThemedStyles } from "../../context/ThemeContext";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { GOOGLE_AUTH_CONFIG } from "../../config/auth";

const { width, height } = Dimensions.get("window");

interface PhoneLoginProps {
  returnUrl?: string;
}

export default function PhoneLogin({ returnUrl }: PhoneLoginProps = {}) {
  const router = useRouter();
  const { signIn, returnUrl: contextReturnUrl, setReturnUrl } = useAuth();
  const { tokens, isSeasonal } = useTheme();
  const styles = useThemedStyles(createStyles);
  const effectiveReturnUrl = returnUrl || contextReturnUrl;
  const insets = useSafeAreaInsets();
  const ctaGradient: readonly [string, string] = isSeasonal
    ? [tokens.cta.primary, tokens.cta.secondary]
    : [tokens.brand.primary, tokens.brand.dark];

  const handleExitAuth = () => {
    if (effectiveReturnUrl) {
      setReturnUrl(null);
      if (effectiveReturnUrl.includes('?')) {
        const [path, queryString] = effectiveReturnUrl.split('?');
        const params: Record<string, string> = {};
        queryString.split('&').forEach(pair => {
          const [k, v] = pair.split('=');
          if (k) params[decodeURIComponent(k)] = decodeURIComponent(v || '');
        });
        router.replace({ pathname: path as any, params });
      } else {
        router.replace(effectiveReturnUrl as any);
      }
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/(tabs)');
    }
  };

  // Mode: 'signin' or 'register'
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');

  // Input states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Focus states
  const [focusedInput, setFocusedInput] = useState<string | null>(null);

  // Legal & Agreement state
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Status & loading
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isAppleAuthAvailable, setIsAppleAuthAvailable] = useState(false);

  // Forgot Password Modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState("");
  const [forgotError, setForgotError] = useState("");

  // Tab switch animation
  const tabSlideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync().then(setIsAppleAuthAvailable).catch(() => {});
    }
  }, []);

  // Google Sign-In setup
  useEffect(() => {
    GoogleSignin.configure(GOOGLE_AUTH_CONFIG);
  }, []);

  // ── Entrance Animations ─────────────────────────────────────────────
  const logoScale = useRef(new Animated.Value(0)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const cardSlide = useRef(new Animated.Value(40)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;
  const errorOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, { toValue: 1, tension: 60, friction: 7, useNativeDriver: true }),
      Animated.timing(logoOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(cardSlide, { toValue: 0, tension: 60, friction: 8, delay: 150, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 600, delay: 150, useNativeDriver: true }),
    ]).start();
  }, []);

  // Error animation
  useEffect(() => {
    Animated.timing(errorOpacity, {
      toValue: errorMessage ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [errorMessage]);

  const switchAuthMode = (mode: 'signin' | 'register') => {
    setAuthMode(mode);
    setErrorMessage("");
    setSuccessMessage("");
    Animated.spring(tabSlideAnim, {
      toValue: mode === 'signin' ? 0 : 1,
      tension: 65,
      friction: 8,
      useNativeDriver: false,
    }).start();
  };

  // ── Submit Handlers ────────────────────────────────────────────────
  const handleEmailLogin = async () => {
    if (!email.trim() || !password) {
      setErrorMessage("Please enter both email and password.");
      return;
    }
    try {
      setIsLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      Animated.sequence([
        Animated.timing(buttonScale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
        Animated.timing(buttonScale, { toValue: 1, duration: 80, useNativeDriver: true }),
      ]).start();

      const res = await emailLogin({
        email: email.trim().toLowerCase(),
        password,
      });

      const authData = (res && (res as any).token) ? res : ((res as any)?.data?.token ? (res as any).data : res);
      if (authData && authData.token) {
        const { token, refreshToken, userId, isNewUser, user } = authData;
        await signIn(token, userId, refreshToken, isNewUser, {
          name: user?.name,
          email: user?.email || email.trim().toLowerCase(),
          phoneNumber: user?.phoneNumber,
        }, effectiveReturnUrl || undefined);
      } else {
        setErrorMessage("Sign-in failed. Please check your credentials.");
      }
    } catch (error: any) {
      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error.message ||
        "Invalid email or password.";
      if (__DEV__) {
        console.warn("[Auth] Email sign-in failed:", apiMessage);
      }
      setErrorMessage(apiMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailRegister = async () => {
    if (!name.trim()) {
      setErrorMessage("Please enter your name.");
      return;
    }
    if (!email.trim()) {
      setErrorMessage("Please enter your email address.");
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }
    if (!agreeToTerms) {
      setErrorMessage("Please accept the Terms of Service & Try-on Policy to continue.");
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      Animated.sequence([
        Animated.timing(buttonScale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
        Animated.timing(buttonScale, { toValue: 1, duration: 80, useNativeDriver: true }),
      ]).start();

      const cleanEmail = email.trim().toLowerCase();

      await registerSendOtp({
        name: name.trim(),
        email: cleanEmail,
        password,
        referralCode: referralCode.trim() ? referralCode.trim().toUpperCase() : undefined,
      });

      // Route to OTP verification screen with email mode
      router.push({
        pathname: "/(auth)/otpVerification",
        params: {
          email: cleanEmail,
          mode: "email",
          returnUrl: effectiveReturnUrl || undefined,
        },
      });
    } catch (error: any) {
      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error.message ||
        "Failed to send verification code. Please try again.";
      if (__DEV__) {
        console.warn("[Auth] Email registration failed:", apiMessage);
      }
      setErrorMessage(apiMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Forgot Password Handlers ───────────────────────────────────────
  const handleForgotPasswordSend = async () => {
    if (!forgotEmail.trim()) {
      setForgotError("Please enter your email address.");
      return;
    }
    try {
      setForgotLoading(true);
      setForgotError("");
      await forgotPasswordSendOtp(forgotEmail.trim().toLowerCase());
      setForgotStep(2);
      setForgotMessage("Verification code sent! Check your inbox.");
    } catch (err: any) {
      setForgotError(err?.response?.data?.message || "Failed to send reset code.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPasswordSubmit = async () => {
    if (!forgotOtp.trim() || forgotOtp.trim().length !== 6) {
      setForgotError("Please enter the 6-digit reset code.");
      return;
    }
    if (!forgotNewPassword || forgotNewPassword.length < 6) {
      setForgotError("New password must be at least 6 characters.");
      return;
    }
    try {
      setForgotLoading(true);
      setForgotError("");
      await resetPasswordWithOtp({
        email: forgotEmail.trim().toLowerCase(),
        otp: forgotOtp.trim(),
        newPassword: forgotNewPassword,
      });
      setShowForgotModal(false);
      setForgotStep(1);
      setForgotOtp("");
      setForgotNewPassword("");
      setAuthMode('signin');
      setErrorMessage("");
      setSuccessMessage("Password reset successfully! Please sign in with your new password.");
    } catch (err: any) {
      setForgotError(err?.response?.data?.message || "Failed to reset password.");
    } finally {
      setForgotLoading(false);
    }
  };

  // ── Social Sign-In ────────────────────────────────────────────────
  const handleGoogleSignIn = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      let idToken;
      const clientId: string = GOOGLE_AUTH_CONFIG.webClientId;
      if (!clientId || clientId.includes("PLACEHOLDER")) {
        console.warn("Using mock token because GOOGLE_WEB_CLIENT_ID is a placeholder.");
        idToken = `mock-google-token-${Date.now()}-mockgoogleid-testuser@example.com`;
      } else {
        if (Platform.OS === 'android') {
          await GoogleSignin.hasPlayServices();
        }
        try {
          await GoogleSignin.signOut();
        } catch (e) {
          // Ignore if user is not signed in
        }
        const userInfo = await GoogleSignin.signIn();
        idToken = userInfo.data?.idToken || (userInfo as any).idToken;
      }

      if (!idToken) {
        throw new Error("No ID Token received from Google");
      }

      const cleanReferral = referralCode.trim() ? referralCode.trim().toUpperCase() : undefined;
      const res = await googleLogin(idToken, cleanReferral);
      const authData = (res && (res as any).token) ? res : ((res as any)?.data?.token ? (res as any).data : res);
      if (authData && authData.token) {
        const { token, refreshToken, userId, isNewUser, user } = authData;
        await signIn(token, userId, refreshToken, isNewUser, {
          name: user?.name,
          email: user?.email,
          phoneNumber: user?.phoneNumber,
        }, effectiveReturnUrl || undefined);
      } else {
        setErrorMessage("Google Sign-in failed. Please try again.");
      }
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        setErrorMessage("Sign-in cancelled by user.");
      } else if (error.code === statusCodes.IN_PROGRESS) {
        setErrorMessage("Sign-in already in progress.");
      } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setErrorMessage(Platform.OS === 'ios' ? "Google Sign-in service not available on this device." : "Google Play Services not available.");
      } else {
        const apiMsg = error?.response?.data?.message || error.message || "Google Authentication failed.";
        if (__DEV__) {
          console.warn("[Auth] Google Sign-In failed:", apiMsg);
        }
        setErrorMessage(apiMsg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    try {
      setIsLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        throw new Error("No identity token received from Apple.");
      }

      const res = await appleLogin({
        identityToken: credential.identityToken,
        user: credential.user,
        fullName: credential.fullName,
        referralCode: referralCode.trim() ? referralCode.trim().toUpperCase() : undefined,
      });

      const authData = (res && (res as any).token) ? res : ((res as any)?.data?.token ? (res as any).data : res);
      if (authData && authData.token) {
        const { token, refreshToken, userId, isNewUser, user } = authData;
        await signIn(token, userId, refreshToken, isNewUser, {
          name: user?.name,
          email: user?.email,
          phoneNumber: user?.phoneNumber,
        }, effectiveReturnUrl || undefined);
      } else {
        setErrorMessage("Apple Sign-in failed. Please try again.");
      }
    } catch (error: any) {
      if (error.code === 'ERR_REQUEST_CANCELED') {
        return;
      }
      const apiMsg = error?.response?.data?.message || error.message || "Apple Authentication failed.";
      if (__DEV__) {
        console.warn("[Auth] Apple Sign-In error:", apiMsg);
      }
      setErrorMessage(apiMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const tabPillLeft = tabSlideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["2%", "51%"],
  });

  return (
    <View style={styles.centerWrapper}>
      {/* Absolute background */}
      <LinearGradient
        colors={[tokens.surface, tokens.bg, tokens.brand.soft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFillObject, { zIndex: -2 }]}
      />

      <KeyboardAvoidingView
        style={{ flex: 1, width: "100%" }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.select({ ios: 0, android: 20 })}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContainer,
            {
              paddingTop: Math.max(insets.top + 8, 24),
              paddingBottom: Math.max(insets.bottom, 24) + 40,
            }
          ]}
          showsVerticalScrollIndicator={false}
          bounces={true}
          keyboardDismissMode="none"
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Top Guest Action ── */}
          <View style={styles.topSkipRow}>
            <TouchableOpacity
              style={styles.topSkipBtn}
              onPress={handleExitAuth}
              activeOpacity={0.7}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={styles.topSkipText}>Skip</Text>
              <Icon name="fwd" size={14} color={tokens.text.muted} />
            </TouchableOpacity>
          </View>

          {/* ── LOGO ── */}
          <Animated.View
            style={[
              styles.logoWrapper,
              { opacity: logoOpacity, transform: [{ scale: logoScale }] },
            ]}
          >
            <Image source={logo} style={styles.logo} resizeMode="contain" />
          </Animated.View>

          {/* ── CARD ── */}
          <Animated.View
            style={[
              styles.cardWrapper,
              { opacity: cardOpacity, transform: [{ translateY: cardSlide }] },
            ]}
          >
            <View style={styles.card}>
              {/* Mode Toggle Switcher */}
              <View style={styles.tabContainer}>
                <Animated.View
                  style={[
                    styles.tabIndicator,
                    { left: tabPillLeft },
                  ]}
                />
                <TouchableOpacity
                  style={styles.tabButton}
                  onPress={() => switchAuthMode('signin')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.tabText,
                      authMode === 'signin' && styles.tabTextActive,
                    ]}
                  >
                    Sign In
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.tabButton}
                  onPress={() => switchAuthMode('register')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.tabText,
                      authMode === 'register' && styles.tabTextActive,
                    ]}
                  >
                    Create Account
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Brand Proposition Badge */}
              <View style={styles.brandBadge}>
                <View style={styles.brandBadgeDot} />
                <Text style={styles.brandBadgeText}>30-MIN TRY AT HOME</Text>
              </View>

              <Text style={styles.welcomeTitle}>
                {authMode === 'signin' ? "Welcome Back" : "Join FlashFits"}
              </Text>
              <Text style={styles.welcomeSubtitle}>
                {authMode === 'signin'
                  ? "Quickly continue with Google or Apple, or use email"
                  : "Join in one tap with Google or Apple, or use email"}
              </Text>

              {/* Error / Success Message */}
              {errorMessage ? (
                <Animated.View style={[styles.errorBox, { opacity: errorOpacity }]}>
                  <AntDesign name="exclamation-circle" size={14} color={tokens.status.err} />
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </Animated.View>
              ) : successMessage ? (
                <View style={styles.successBox}>
                  <Icon name="check" variant="filled" size={16} color={tokens.status.ok} />
                  <Text style={styles.successText}>{successMessage}</Text>
                </View>
              ) : null}

              {/* ── Primary Social Sign-In (Apple & Google) ── */}
              {Platform.OS === 'ios' && isAppleAuthAvailable && (
                <View style={{ marginBottom: 10 }}>
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={16}
                    style={{ width: "100%", height: 50 }}
                    onPress={handleAppleSignIn}
                  />
                </View>
              )}

              <TouchableOpacity
                style={styles.googleBtn}
                disabled={isLoading}
                onPress={handleGoogleSignIn}
                activeOpacity={0.85}
              >
                <AntDesign name="google" size={19} color="#0F172A" />
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              </TouchableOpacity>

              {/* ── Email Divider ── */}
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR CONTINUE WITH EMAIL</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* ── Form Inputs ── */}
              {authMode === 'register' && (
                <View
                  style={[
                    styles.inputBox,
                    focusedInput === 'name' && styles.inputBoxFocused,
                  ]}
                >
                  <Icon
                    name="user"
                    size={18}
                    color={focusedInput === 'name' ? tokens.brand.dark : tokens.text.muted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Full Name"
                    placeholderTextColor={tokens.text.faint}
                    value={name}
                    onChangeText={setName}
                    onFocus={() => setFocusedInput('name')}
                    onBlur={() => setFocusedInput(null)}
                    editable={!isLoading}
                    autoCapitalize="words"
                    textContentType="name"
                    selectionColor={tokens.brand.primary}
                  />
                </View>
              )}

              <View
                style={[
                  styles.inputBox,
                  focusedInput === 'email' && styles.inputBoxFocused,
                ]}
              >
                <Icon
                  name="mail"
                  size={18}
                  color={focusedInput === 'email' ? tokens.brand.dark : tokens.text.muted}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Email Address"
                  placeholderTextColor={tokens.text.faint}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setFocusedInput('email')}
                  onBlur={() => setFocusedInput(null)}
                  editable={!isLoading}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoCorrect={false}
                  selectionColor={tokens.brand.primary}
                />
              </View>

              <View
                style={[
                  styles.inputBox,
                  focusedInput === 'password' && styles.inputBoxFocused,
                ]}
              >
                <Icon
                  name="lock"
                  size={18}
                  color={focusedInput === 'password' ? tokens.brand.dark : tokens.text.muted}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder={authMode === 'signin' ? "Password" : "Password (min. 6 characters)"}
                  placeholderTextColor={tokens.text.faint}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => setFocusedInput('password')}
                  onBlur={() => setFocusedInput(null)}
                  editable={!isLoading}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  textContentType={authMode === 'signin' ? "password" : "newPassword"}
                  selectionColor={tokens.brand.primary}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeButton}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={19}
                    color={showPassword ? tokens.brand.primary : tokens.text.muted}
                  />
                </TouchableOpacity>
              </View>

              {authMode === 'signin' ? (
                <TouchableOpacity
                  onPress={() => {
                    setForgotEmail(email);
                    setForgotStep(1);
                    setForgotError("");
                    setForgotMessage("");
                    setShowForgotModal(true);
                  }}
                  style={styles.forgotBtn}
                  activeOpacity={0.7}
                >
                  <Text style={styles.forgotText}>Forgot Password?</Text>
                </TouchableOpacity>
              ) : (
                <View
                  style={[
                    styles.inputBox,
                    focusedInput === 'referral' && styles.inputBoxFocused,
                  ]}
                >
                  <Icon
                    name="gift"
                    size={18}
                    color={focusedInput === 'referral' ? tokens.brand.dark : tokens.text.muted}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Referral Code (Optional)"
                    placeholderTextColor={tokens.text.faint}
                    value={referralCode}
                    onChangeText={setReferralCode}
                    onFocus={() => setFocusedInput('referral')}
                    onBlur={() => setFocusedInput(null)}
                    editable={!isLoading}
                    autoCapitalize="characters"
                    textContentType="none"
                    selectionColor={tokens.brand.primary}
                  />
                </View>
              )}

              {/* Registration Terms & Agreement Checkbox */}
              {authMode === 'register' && (
                <View style={styles.agreementRow}>
                  <TouchableOpacity
                    style={[
                      styles.checkboxBox,
                      agreeToTerms && styles.checkboxBoxChecked,
                    ]}
                    onPress={() => {
                      setAgreeToTerms((prev) => !prev);
                      if (errorMessage) setErrorMessage("");
                    }}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {agreeToTerms && (
                      <Icon name="check" size={13} color={tokens.cta.onPrimary} />
                    )}
                  </TouchableOpacity>
                  <View style={styles.agreementTextContainer}>
                    <Text style={styles.agreementText}>
                      I accept FlashFits&apos;{" "}
                      <Text
                        style={styles.agreementLink}
                        onPress={() => setShowTermsModal(true)}
                      >
                        Terms of Service, Doorstep Try-on Rules
                      </Text>{" "}
                      and{" "}
                      <Text
                        style={styles.agreementLink}
                        onPress={() => WebBrowser.openBrowserAsync('https://www.theflashfits.com/privacy-policy')}
                      >
                        Privacy Policy
                      </Text>
                    </Text>
                  </View>
                </View>
              )}

              {/* Action Button */}
              <Animated.View style={{ transform: [{ scale: buttonScale }], marginTop: 6 }}>
                <TouchableOpacity
                  style={styles.mainBtn}
                  disabled={isLoading}
                  onPress={authMode === 'signin' ? handleEmailLogin : handleEmailRegister}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={ctaGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.mainBtnGradient}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
                    ) : (
                      <>
                        <Text style={styles.mainBtnText}>
                          {authMode === 'signin' ? "Sign In" : "Send Verification Code"}
                        </Text>
                        <AntDesign name="arrow-right" size={16} color={tokens.cta.onPrimary} style={{ marginLeft: 6 }} />
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </Animated.View>

              {authMode === 'register' && (
                <Text style={styles.registerOtpNotice}>
                  We&apos;ll send a 6-digit verification code to your email.
                </Text>
              )}

              {/* Continue as Guest Button */}
              <TouchableOpacity
                style={[styles.guestBtn, { marginTop: 14 }]}
                onPress={handleExitAuth}
                activeOpacity={0.85}
              >
                <Icon name="bag" size={19} color={tokens.text.secondary} />
                <Text style={styles.guestBtnText}>Continue as Guest</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>

          {/* ── Terms ── */}
          <View style={styles.termsBox}>
            <Text style={styles.terms}>
              By continuing, you agree to our{" "}
              <Text
                style={styles.link}
                onPress={() => WebBrowser.openBrowserAsync('https://www.theflashfits.com/terms-of-service')}
              >
                Terms of Service
              </Text>{" "}
              and{" "}
              <Text
                style={styles.link}
                onPress={() => WebBrowser.openBrowserAsync('https://www.theflashfits.com/privacy-policy')}
              >
                Privacy Policy
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Forgot Password Modal ── */}
      <Modal
        visible={showForgotModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowForgotModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.modalContentWrapper}
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Reset Password</Text>
                <TouchableOpacity
                  onPress={() => setShowForgotModal(false)}
                  style={styles.modalCloseBtn}
                >
                  <Icon name="close" size={20} color={tokens.text.muted} />
                </TouchableOpacity>
              </View>

              {forgotError ? (
                <View style={styles.modalErrorBox}>
                  <AntDesign name="exclamation-circle" size={14} color={tokens.status.err} />
                  <Text style={styles.modalErrorText}>{forgotError}</Text>
                </View>
              ) : null}

              {forgotMessage ? (
                <View style={styles.modalSuccessBox}>
                  <Icon name="check" variant="filled" size={16} color={tokens.status.ok} />
                  <Text style={styles.modalSuccessText}>{forgotMessage}</Text>
                </View>
              ) : null}

              {forgotStep === 1 ? (
                <>
                  <Text style={styles.modalSubtitle}>
                    Enter your account email to receive a 6-digit password reset code.
                  </Text>
                  <View style={styles.modalInputBox}>
                    <Icon name="mail" size={18} color={tokens.text.muted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Email Address"
                      placeholderTextColor={tokens.text.faint}
                      value={forgotEmail}
                      onChangeText={setForgotEmail}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.modalActionBtn}
                    disabled={forgotLoading}
                    onPress={handleForgotPasswordSend}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={ctaGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.modalActionBtnGradient}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
                      ) : (
                        <Text style={styles.modalActionBtnText}>Send Reset Code</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.modalSubtitle}>
                    Enter the 6-digit code sent to <Text style={{ fontWeight: '700', color: tokens.text.primary }}>{forgotEmail}</Text> and your new password.
                  </Text>
                  <View style={styles.modalInputBox}>
                    <Ionicons name="key-outline" size={18} color={tokens.text.muted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="6-Digit Reset Code"
                      placeholderTextColor={tokens.text.faint}
                      value={forgotOtp}
                      onChangeText={setForgotOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                  <View style={styles.modalInputBox}>
                    <Icon name="lock" size={18} color={tokens.text.muted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.textInput}
                      placeholder="New Password (min. 6 chars)"
                      placeholderTextColor={tokens.text.faint}
                      value={forgotNewPassword}
                      onChangeText={setForgotNewPassword}
                      secureTextEntry
                      autoCapitalize="none"
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.modalActionBtn}
                    disabled={forgotLoading}
                    onPress={handleResetPasswordSubmit}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={ctaGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.modalActionBtnGradient}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator size="small" color={tokens.cta.onPrimary} />
                      ) : (
                        <Text style={styles.modalActionBtnText}>Update Password</Text>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* ── Terms & Doorstep Try-on Policy Modal ── */}
      <Modal
        visible={showTermsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTermsModal(false)}
      >
        <View style={styles.termsModalBackdrop}>
          <View style={styles.termsModalCard}>
            {/* Header */}
            <View style={styles.termsModalHeader}>
              <View style={{ flex: 1 }}>
                <View style={styles.termsModalBadge}>
                  <View style={styles.termsModalBadgeDot} />
                  <Text style={styles.termsModalBadgeText}>CUSTOMER AGREEMENT</Text>
                </View>
                <Text style={styles.termsModalTitle}>Terms &amp; Doorstep Try-on Policy</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowTermsModal(false)}
                style={styles.modalCloseBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={22} color={tokens.text.muted} />
              </TouchableOpacity>
            </View>

            {/* Scrollable Rules Content */}
            <ScrollView
              style={styles.termsModalScroll}
              showsVerticalScrollIndicator={true}
              contentContainerStyle={{ paddingBottom: 16 }}
            >
              <Text style={styles.termsIntro}>
                Welcome to FlashFits! By registering, you agree to our service terms and doorstep trial protocol designed to keep fashion fast, fair, and seamless.
              </Text>

              {/* Rule Card 1 */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="clock" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>1. Doorstep Fitting Window</Text>
                  <Text style={styles.ruleDesc}>
                    Our delivery partner brings your selected styles directly to your door. You can try on garments in private comfort while the partner waits outside. Items cannot be taken away from the delivery address.
                  </Text>
                </View>
              </View>

              {/* Rule Card 2 */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="tag" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>2. Tags &amp; Garment Care</Text>
                  <Text style={styles.ruleDesc}>
                    All original brand tags, barcode stickers, and hygiene seals must remain intact. Clothes must be tried on carefully and kept clean—free from perfume, deodorant marks, makeup, tears, or stretching.
                  </Text>
                </View>
              </View>

              {/* Rule Card 3 */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="card" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>3. Pay Only For What You Keep</Text>
                  <Text style={styles.ruleDesc}>
                    Unwanted items are handed right back to the delivery partner immediately after your trial. For the garments you love and keep, settle payment on the spot via UPI, Card, or Cash.
                  </Text>
                </View>
              </View>

              {/* Rule Card 4 */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="info" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>4. Damaged or Non-Returned Items</Text>
                  <Text style={styles.ruleDesc}>
                    Items with removed/cut tags, stains, or physical damage, as well as any item not handed back to the partner, are deemed purchased and will be billed to your registered account.
                  </Text>
                </View>
              </View>

              {/* Rule Card 5: Courier Orders */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="box" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>5. Courier Orders: 3-Day Return Window</Text>
                  <Text style={styles.ruleDesc}>
                    For distant merchant orders shipped via courier, customers can request a return within 3 days of delivery via the in-app tracking screen. Returned garments must be unworn with all brand tags intact.
                  </Text>
                </View>
              </View>

              {/* Rule Card 6 */}
              <View style={styles.ruleCard}>
                <View style={styles.ruleIconCircle}>
                  <Icon name="lock" size={20} color={tokens.brand.dark} />
                </View>
                <View style={styles.ruleContent}>
                  <Text style={styles.ruleTitle}>6. Privacy &amp; DPDP Act 2023</Text>
                  <Text style={styles.ruleDesc}>
                    Your personal information, phone number, and location are protected under India&apos;s Digital Personal Data Protection Act (DPDP Act 2023) and used solely for fulfilling orders and tracking delivery.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.fullWebLink}
                onPress={() => WebBrowser.openBrowserAsync('https://www.theflashfits.com/terms-of-service')}
              >
                <Ionicons name="open-outline" size={14} color={tokens.brand.dark} />
                <Text style={styles.fullWebLinkText}>Read Full Terms of Service</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.fullWebLink, { marginTop: 0 }]}
                onPress={() => WebBrowser.openBrowserAsync('https://www.theflashfits.com/privacy-policy')}
              >
                <Icon name="shield" size={14} color={tokens.brand.dark} />
                <Text style={styles.fullWebLinkText}>Read Privacy Policy</Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Modal Bottom CTA */}
            <View style={styles.termsModalFooter}>
              <TouchableOpacity
                style={styles.modalAcceptBtn}
                onPress={() => {
                  setAgreeToTerms(true);
                  setErrorMessage("");
                  setShowTermsModal(false);
                }}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={ctaGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.modalAcceptBtnGradient}
                >
                  <Icon name="check" variant="filled" size={18} color={tokens.cta.onPrimary} style={{ marginRight: 6 }} />
                  <Text style={styles.modalAcceptBtnText}>I Understand &amp; Agree</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (t: ThemeTokens) => StyleSheet.create({
  centerWrapper: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingBottom: 40,
    alignItems: "center",
  },
  topSkipRow: {
    width: "100%",
    alignItems: "flex-end",
    paddingTop: 8,
    paddingBottom: 8,
  },
  topSkipBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: t.surfaceAlt,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: t.border,
    gap: 4,
  },
  topSkipText: {
    fontSize: 13,
    fontWeight: "700",
    color: t.text.secondary,
    fontFamily: "Manrope-Bold",
  },

  /* ── LOGO ── */
  logoWrapper: { marginBottom: 16, alignItems: "center" },
  logo: { width: Math.min(width * 0.72, 280), height: 95 },

  /* ── CARD ── */
  cardWrapper: { width: "100%", marginBottom: 20 },
  card: {
    backgroundColor: t.surface,
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    borderColor: t.border,
  },

  /* ── TAB SWITCHER ── */
  tabContainer: {
    flexDirection: "row",
    backgroundColor: t.surfaceAlt,
    borderRadius: 16,
    height: 44,
    padding: 3,
    marginBottom: 16,
    position: "relative",
  },
  tabIndicator: {
    position: "absolute",
    top: 3,
    bottom: 3,
    width: "47%",
    backgroundColor: t.cta.primary,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: t.brand.softLine,
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: t.text.muted,
    fontFamily: "Manrope-SemiBold",
  },
  tabTextActive: {
    color: t.cta.onPrimary,
    fontWeight: "700",
    fontFamily: "Manrope-Bold",
  },

  /* ── BRAND PROPOSITION BADGE ── */
  brandBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: t.brand.soft,
    borderWidth: 1,
    borderColor: t.brand.softLine,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
    gap: 6,
  },
  brandBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: t.brand.primary,
  },
  brandBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: t.brand.deep,
    letterSpacing: 1.2,
    fontFamily: "Manrope-Bold",
  },

  welcomeTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: t.text.primary,
    textAlign: "center",
    marginBottom: 4,
    fontFamily: "Manrope-Bold",
  },
  welcomeSubtitle: {
    fontSize: 13,
    color: t.text.muted,
    textAlign: "center",
    marginBottom: 16,
    fontFamily: "Manrope-Medium",
    lineHeight: 19,
  },

  /* ── INPUT BOX ── */
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.bg,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 12,
  },
  inputBoxFocused: {
    borderColor: t.brand.primary,
    backgroundColor: t.surface,
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: t.text.primary,
    fontWeight: "500",
    fontFamily: "Manrope-Medium",
  },
  eyeButton: {
    padding: 4,
  },

  forgotBtn: {
    alignSelf: "flex-end",
    marginBottom: 12,
    marginTop: -4,
    paddingVertical: 4,
  },
  forgotText: {
    fontSize: 13,
    color: t.brand.dark,
    fontWeight: "700",
    fontFamily: "Manrope-SemiBold",
  },

  /* ── ERROR ── */
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: t.status.errSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.status.errSoft,
  },
  errorText: {
    fontSize: 13,
    color: t.status.err,
    fontWeight: "500",
    fontFamily: "Manrope-Medium",
    flex: 1,
  },
  successBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: t.status.okSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.status.okSoft,
  },
  successText: {
    fontSize: 13,
    color: t.status.ok,
    fontWeight: "600",
    fontFamily: "Manrope-Medium",
    flex: 1,
  },

  /* ── PRIMARY BUTTON ── */
  mainBtn: {
    borderRadius: 16,
    overflow: "hidden",
  },
  mainBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  mainBtnText: {
    fontSize: 16,
    fontWeight: "700",
    color: t.cta.onPrimary,
    fontFamily: "Manrope-Bold",
  },
  registerOtpNotice: {
    fontSize: 12,
    color: t.text.muted,
    textAlign: "center",
    marginTop: 8,
    fontFamily: "Manrope-Medium",
  },

  /* ── DIVIDER ── */
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: t.border,
  },
  dividerText: {
    paddingHorizontal: 12,
    fontSize: 12,
    fontWeight: "600",
    color: t.text.faint,
    fontFamily: "Manrope-SemiBold",
  },

  /* ── GOOGLE BUTTON (preserve brand contrast) ── */
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: 16,
    paddingVertical: 14,
    gap: 10,
    backgroundColor: t.surface,
  },
  googleBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: t.text.primary,
    fontFamily: "Manrope-Bold",
  },
  guestBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: 16,
    paddingVertical: 14,
    gap: 10,
    backgroundColor: t.bg,
    marginTop: 10,
  },
  guestBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: t.text.secondary,
    fontFamily: "Manrope-Bold",
  },

  /* ── TERMS ── */
  termsBox: { alignItems: "center", paddingHorizontal: 16 },
  terms: { fontSize: 12, color: t.text.muted, textAlign: "center", lineHeight: 18 },
  link: { color: t.brand.dark, fontWeight: "700" },

  /* ── MODAL STYLES ── */
  modalBackdrop: {
    flex: 1,
    backgroundColor: t.overlay,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  modalContentWrapper: {
    width: "100%",
    maxWidth: 400,
  },
  modalCard: {
    backgroundColor: t.surface,
    borderRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: t.text.primary,
    fontFamily: "Manrope-Bold",
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: t.text.muted,
    marginBottom: 16,
    lineHeight: 20,
  },
  modalInputBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 12,
  },
  modalActionBtn: {
    borderRadius: 14,
    overflow: "hidden",
    marginTop: 6,
  },
  modalActionBtnGradient: {
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalActionBtnText: {
    color: t.cta.onPrimary,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Manrope-Bold",
  },
  modalErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 10,
    backgroundColor: t.status.errSoft,
    borderRadius: 10,
    marginBottom: 12,
  },
  modalErrorText: {
    color: t.status.err,
    fontSize: 13,
    flex: 1,
  },
  modalSuccessBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 10,
    backgroundColor: t.status.okSoft,
    borderRadius: 10,
    marginBottom: 12,
  },
  modalSuccessText: {
    color: t.status.ok,
    fontSize: 13,
    flex: 1,
  },

  /* ── REGISTRATION AGREEMENT CHECKBOX ── */
  agreementRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
    marginTop: 2,
    paddingHorizontal: 2,
    gap: 10,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: t.borderStrong,
    backgroundColor: t.surface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxBoxChecked: {
    backgroundColor: t.cta.primary,
    borderColor: t.cta.primary,
  },
  agreementTextContainer: {
    flex: 1,
  },
  agreementText: {
    fontSize: 12,
    color: t.text.muted,
    lineHeight: 18,
    fontFamily: "Manrope-Medium",
  },
  agreementLink: {
    color: t.brand.dark,
    fontWeight: "700",
    fontFamily: "Manrope-Bold",
    textDecorationLine: "underline",
  },

  /* ── TERMS MODAL ── */
  termsModalBackdrop: {
    flex: 1,
    backgroundColor: t.overlay,
    justifyContent: "flex-end",
  },
  termsModalCard: {
    backgroundColor: t.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
    maxHeight: height * 0.85,
  },
  termsModalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: t.surfaceAlt,
  },
  termsModalBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: t.brand.soft,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: t.brand.softLine,
    marginBottom: 6,
    gap: 5,
  },
  termsModalBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: t.brand.primary,
  },
  termsModalBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: t.brand.deep,
    letterSpacing: 1,
    fontFamily: "Manrope-Bold",
  },
  termsModalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: t.text.primary,
    fontFamily: "Manrope-Bold",
  },
  termsModalScroll: {
    maxHeight: height * 0.55,
  },
  termsIntro: {
    fontSize: 13,
    color: t.text.muted,
    lineHeight: 19,
    marginBottom: 16,
    fontFamily: "Manrope-Medium",
  },
  ruleCard: {
    flexDirection: "row",
    backgroundColor: t.bg,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  ruleIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: t.brand.soft,
    borderWidth: 1,
    borderColor: t.brand.softLine,
    alignItems: "center",
    justifyContent: "center",
  },
  ruleContent: {
    flex: 1,
  },
  ruleTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: t.text.primary,
    marginBottom: 3,
    fontFamily: "Manrope-Bold",
  },
  ruleDesc: {
    fontSize: 12,
    color: t.text.secondary,
    lineHeight: 17,
    fontFamily: "Manrope-Regular",
  },
  fullWebLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 6,
    marginTop: 6,
  },
  fullWebLinkText: {
    fontSize: 13,
    color: t.brand.dark,
    fontWeight: "700",
    fontFamily: "Manrope-SemiBold",
    textDecorationLine: "underline",
  },
  termsModalFooter: {
    marginTop: 12,
    paddingTop: 8,
  },
  modalAcceptBtn: {
    borderRadius: 16,
    overflow: "hidden",
  },
  modalAcceptBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
  },
  modalAcceptBtnText: {
    color: t.cta.onPrimary,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Manrope-Bold",
  },
});
