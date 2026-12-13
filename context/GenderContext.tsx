import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from './AuthContext';

export type Gender = 'Men' | 'Women' | 'Kids';
export type SubGender = 'All' | 'Boys' | 'Girls';
export type GenderPreference = 'male' | 'female' | 'prefer_not_to_say';

const GENDER_KEY = 'user_gender';
const SUB_GENDER_KEY = 'user_sub_gender';
const GENDER_PREF_KEY = 'user_gender_preference';

interface GenderContextType {
  selectedGender: Gender;
  setSelectedGender: (gender: Gender) => void;
  selectedSubGender: SubGender;
  setSelectedSubGender: (subGender: SubGender) => void;
  genderPreference: GenderPreference | null;
  setGenderPreference: (pref: GenderPreference) => Promise<void>;
  isInitializing: boolean;
}

const GenderContext = createContext<GenderContextType | undefined>(undefined);

export const GenderProvider = ({ children }: { children: ReactNode }) => {
  const [selectedGender, setSelectedGender] = useState<Gender>('Men');
  const [selectedSubGender, setSelectedSubGender] = useState<SubGender>('All');
  const [genderPreference, setGenderPreferenceState] = useState<GenderPreference | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    const loadGender = async () => {
      try {
        const [savedPref, saved, savedSub] = await Promise.all([
          SecureStore.getItemAsync(GENDER_PREF_KEY),
          SecureStore.getItemAsync(GENDER_KEY),
          SecureStore.getItemAsync(SUB_GENDER_KEY),
        ]);

        const validPref: GenderPreference | null =
          savedPref === 'male' || savedPref === 'female' || savedPref === 'prefer_not_to_say'
            ? savedPref
            : null;
        setGenderPreferenceState(validPref);

        if (validPref === 'male') {
          setSelectedGender('Men');
        } else if (validPref === 'female') {
          setSelectedGender('Women');
        } else if (validPref === 'prefer_not_to_say') {
          if (saved && ['Men', 'Women', 'Kids'].includes(saved)) {
            setSelectedGender(saved as Gender);
          } else {
            setSelectedGender('Women');
          }
        } else if (saved && ['Men', 'Women', 'Kids'].includes(saved)) {
          setSelectedGender(saved as Gender);
        } else {
          setSelectedGender('Men');
        }

        if (savedSub && ['All', 'Boys', 'Girls'].includes(savedSub)) {
          setSelectedSubGender(savedSub as SubGender);
        } else {
          setSelectedSubGender('All');
        }
      } catch (error) {
        console.error('Failed to load gender:', error);
      } finally {
        setIsInitializing(false);
      }
    };
    loadGender();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      const defaultOnLogout: Gender =
        genderPreference === 'female' || genderPreference === 'prefer_not_to_say' ? 'Women' : 'Men';
      setSelectedGender(defaultOnLogout);
      setSelectedSubGender('All');
      SecureStore.deleteItemAsync(GENDER_KEY).catch(e =>
        console.error('Failed to clear gender on logout:', e)
      );
      SecureStore.deleteItemAsync(SUB_GENDER_KEY).catch(e =>
        console.error('Failed to clear sub-gender on logout:', e)
      );
    }
  }, [isAuthenticated, genderPreference]);

  const handleSetGender = useCallback(async (gender: Gender) => {
    setSelectedGender(gender);
    // Reset sub-gender if transitioning away from Kids
    if (gender !== 'Kids') {
      setSelectedSubGender('All');
      try {
        await SecureStore.setItemAsync(SUB_GENDER_KEY, 'All');
      } catch (e) {}
    }
    try {
      await SecureStore.setItemAsync(GENDER_KEY, gender);
    } catch (error) {
      console.error('Failed to save gender:', error);
    }
  }, []);

  const handleSetSubGender = useCallback(async (subGender: SubGender) => {
    setSelectedSubGender(subGender);
    try {
      await SecureStore.setItemAsync(SUB_GENDER_KEY, subGender);
    } catch (error) {
      console.error('Failed to save sub-gender:', error);
    }
  }, []);

  const handleSetGenderPreference = useCallback(async (pref: GenderPreference) => {
    setGenderPreferenceState(pref);
    try {
      await SecureStore.setItemAsync(GENDER_PREF_KEY, pref);
    } catch (error) {
      console.error('Failed to save gender preference:', error);
    }
    const nextGender: Gender = pref === 'male' ? 'Men' : 'Women';
    await handleSetGender(nextGender);
  }, [handleSetGender]);

  const contextValue = useMemo(() => ({
    selectedGender,
    setSelectedGender: handleSetGender,
    selectedSubGender,
    setSelectedSubGender: handleSetSubGender,
    genderPreference,
    setGenderPreference: handleSetGenderPreference,
    isInitializing,
  }), [selectedGender, handleSetGender, selectedSubGender, handleSetSubGender, genderPreference, handleSetGenderPreference, isInitializing]);

  return (
    <GenderContext.Provider value={contextValue}>
      {children}
    </GenderContext.Provider>
  );
};

export const useGender = () => {
  const context = useContext(GenderContext);
  if (!context) {
    throw new Error('useGender must be used within a GenderProvider');
  }
  return context;
};
