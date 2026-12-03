import React, { useEffect, useState } from 'react';
import { Platform, View, useColorScheme } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import Toast from 'react-native-toast-message';
import { supabase } from '@/lib/supabase';
import { track } from '@/lib/track';

type Props = {
  /** Button label: "Logg inn med Apple" vs "Fortsett med Apple". */
  mode: 'signIn' | 'signUp';
};

/**
 * Native Sign in with Apple, handed to Supabase as an ID token.
 *
 * If the person scanned a receipt as a guest first, they hold an anonymous
 * session. We remember its token before signing in and hand it to
 * claim-anonymous-receipts afterwards, exactly like email login does, so the
 * guest receipt moves over to the Apple account.
 */
export function AppleSignInButton({ mode }: Props) {
  const colorScheme = useColorScheme();
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  if (!available) return null;

  const handlePress = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const {
        data: { session: before },
      } = await supabase.auth.getSession();
      const anonymousToken = before?.user?.is_anonymous ? before.access_token : null;

      // Apple gets the SHA-256 of the nonce, Supabase gets the raw value and
      // checks that they match. This stops a captured token being replayed.
      const rawNonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        rawNonce,
      );

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });

      if (!credential.identityToken) {
        throw new Error('Apple returnerte ingen identitet.');
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
        nonce: rawNonce,
      });
      if (error) throw error;

      // Apple only shares the name the very first time. Keep it if we got it.
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ');
      if (fullName) {
        supabase.auth.updateUser({ data: { full_name: fullName } }).catch(() => {});
      }

      if (anonymousToken && data.user) {
        try {
          await supabase.functions.invoke('claim-anonymous-receipts', {
            body: { anon_access_token: anonymousToken },
          });
        } catch {
          // The receipt stays on the anonymous user; signing in must not fail over it.
        }
      }

      track('signup_completed', { mode: 'apple', had_guest_session: !!anonymousToken });
      router.replace('/(app)/dashboard');
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'ERR_REQUEST_CANCELED') return; // User closed the Apple sheet.
      Toast.show({
        type: 'error',
        text1: 'Innlogging med Apple feilet',
        text2: e instanceof Error ? e.message : 'Prøv igjen.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ opacity: busy ? 0.6 : 1 }} pointerEvents={busy ? 'none' : 'auto'}>
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={
          mode === 'signUp'
            ? AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
            : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
        }
        buttonStyle={
          colorScheme === 'dark'
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={12}
        style={{ width: '100%', height: 50 }}
        onPress={handlePress}
      />
    </View>
  );
}
