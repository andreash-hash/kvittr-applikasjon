import React, { useState } from 'react';
import { View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { supabase } from '@/lib/supabase';
import { AppleSignInButton } from '@/components/AppleSignInButton';
import { useAuth } from '@/hooks/useAuth';
import { track } from '@/lib/track';

export default function SignupScreen() {
  const { isAnonymous } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  // A person who has already scanned is signed in anonymously. Adding an email
  // and password to that same user keeps their receipt without moving anything.
  const handleLinkAccount = async () => {
    setLoading(true);
    const { error } = await supabase.auth.updateUser(
      { email: email.trim(), password },
      { emailRedirectTo: 'kvittr://verify-success' },
    );
    setLoading(false);

    if (error) {
      const alreadyUsed =
        (error as { code?: string }).code === 'email_exists' ||
        /already|registered|exists/i.test(error.message);
      if (alreadyUsed) {
        Toast.show({
          type: 'info',
          text1: 'Denne e-posten har allerede en konto',
          text2: 'Logg inn, så flytter vi kvitteringen over til kontoen din.',
        });
        router.push('/(auth)/login');
      } else {
        Toast.show({ type: 'error', text1: 'Registrering feilet', text2: error.message });
      }
      return;
    }

    track('signup_completed', { mode: 'link' });
    Toast.show({
      type: 'success',
      text1: 'Sjekk e-posten din',
      text2: 'Bekreft e-postadressen for å fullføre kontoen. Kvitteringen din er lagret.',
    });
    router.replace('/(app)/dashboard');
  };

  const handleSignup = async () => {
    if (!email.trim() || !password) return;
    if (password !== confirm) {
      Toast.show({ type: 'error', text1: 'Passordene stemmer ikke' });
      return;
    }
    if (password.length < 8) {
      Toast.show({ type: 'error', text1: 'Passordet må være minst 8 tegn' });
      return;
    }

    if (isAnonymous) {
      await handleLinkAccount();
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: 'kvittr://verify-success' },
    });
    setLoading(false);

    if (error) {
      Toast.show({ type: 'error', text1: 'Registrering feilet', text2: error.message });
    } else {
      track('signup_completed', { mode: 'new' });
      Toast.show({
        type: 'success',
        text1: 'Sjekk e-posten din',
        text2: 'Vi har sendt deg en bekreftelseslenke. Sjekk også søppelpost.',
      });
      router.replace('/(auth)/login');
    }
  };

  const canSubmit = email.trim() && password && confirm && password === confirm;
  // The button is disabled on mismatch, so the toasts in handleSignup can't
  // fire for it — show the reason inline instead of leaving a dead button.
  const passwordError = password && password.length < 8 ? 'Passordet må være minst 8 tegn' : undefined;
  const confirmError = confirm && password !== confirm ? 'Passordene stemmer ikke' : undefined;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-1 px-6 pt-12 pb-8">
            <View className="items-center mb-10">
              <Logo size="large" />
            </View>

            <Text className="text-2xl font-bold text-foreground mb-2">Opprett konto</Text>
            <Text className="text-muted-foreground mb-8">
              {isAnonymous
                ? 'Kvitteringen din følger med. Legg til e-post og passord for å beholde den.'
                : 'Lagre kvitteringene dine trygt i skyen'}
            </Text>

            <AppleSignInButton mode="signUp" />
            <View className="flex-row items-center gap-3 my-6">
              <View className="flex-1 h-px bg-border" />
              <Text className="text-muted-foreground text-sm">eller med e-post</Text>
              <View className="flex-1 h-px bg-border" />
            </View>

            <View className="gap-4">
              <Input
                label="E-post"
                value={email}
                onChangeText={setEmail}
                placeholder="din@epost.no"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
              <Input
                label="Passord"
                value={password}
                onChangeText={setPassword}
                placeholder="Minst 8 tegn"
                secureTextEntry
                autoComplete="new-password"
                error={passwordError}
              />
              <Input
                label="Bekreft passord"
                value={confirm}
                onChangeText={setConfirm}
                placeholder="••••••••"
                secureTextEntry
                autoComplete="new-password"
                error={confirmError}
              />
            </View>

            <View className="mt-8 gap-3">
              <Button onPress={handleSignup} loading={loading} disabled={!canSubmit}>
                Registrer deg
              </Button>

              <Button variant="ghost" onPress={() => router.replace('/(app)/dashboard')}>
                Fortsett som gjest
              </Button>
            </View>

            <View className="flex-row justify-center mt-8">
              <Text className="text-muted-foreground">Har du allerede konto? </Text>
              <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
                <Text className="text-primary font-medium">Logg inn</Text>
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-muted-foreground text-center mt-6 leading-5">
              Ved å registrere deg godtar du våre{' '}
              <Text className="text-primary">vilkår</Text> og{' '}
              <Text className="text-primary">personvernerklæring</Text>.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
