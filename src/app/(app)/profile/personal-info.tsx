import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Camera, Mail, MapPin, UserRound } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/profile/screen-header";
import { Alert, Button, Input, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { authErrorMessage, logAuthIssue, splitName } from "@/lib/auth/errors";
import { validateName } from "@/lib/auth/validate";
import { lightImpact } from "@/lib/haptics";
import { homeCity, MAX_PHOTO_BYTES, validateCity } from "@/lib/profile";
import { colors } from "@/theme";

type Notice = { variant: "success" | "error"; message: string };

/** Edit name, home city, and photo. Everything is stored on the Clerk user. */
export default function PersonalInfo() {
  const insets = useSafeAreaInsets();
  const { isLoaded, user } = useUser();
  const savedName = user?.fullName ?? "";
  const savedCity = homeCity(user) ?? "";
  const [name, setName] = useState(savedName);
  const [city, setCity] = useState(savedCity);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [nameError, setNameError] = useState<string>();
  const [cityError, setCityError] = useState<string>();

  if (!isLoaded || !user) return <View className="flex-1 bg-surface" />;

  const email = user.primaryEmailAddress?.emailAddress;
  const nameChanged = name.trim().replace(/\s+/g, " ") !== savedName;
  const cityChanged = city.trim() !== savedCity;

  const save = async () => {
    const nErr = validateName(name);
    const cErr = validateCity(city);
    setNameError(nErr);
    setCityError(cErr);
    if (nErr || cErr) return;
    setSaving(true);
    setNotice(undefined);
    try {
      if (nameChanged) {
        const { firstName, lastName } = splitName(name);
        await user.update({ firstName, lastName: lastName ?? "" });
        posthog?.capture("profile_updated", { field: "name" });
      }
      if (cityChanged) {
        // Deep merge; null removes the key.
        await user.updateMetadata({ unsafeMetadata: { homeCity: city.trim() || null } });
        posthog?.capture("profile_updated", { field: "city" });
      }
      lightImpact();
      setNotice({ variant: "success", message: "Your profile is up to date." });
    } catch (e) {
      setNotice({ variant: "error", message: authErrorMessage(e, "profile: update()") });
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async () => {
    setNotice(undefined);
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
    } catch (e) {
      logAuthIssue("profile: launchImageLibraryAsync()", e);
      return setNotice({
        variant: "error",
        message: "We couldn't open your photos. Allow Roam to access photos in your phone's settings.",
      });
    }
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.base64) {
      logAuthIssue("profile: picked image has no base64", { mimeType: asset?.mimeType, size: asset?.fileSize });
      return setNotice({ variant: "error", message: "We couldn't read that photo. Try a different one." });
    }
    // Base64 is 4/3 of the bytes; fileSize can be missing.
    const bytes = asset.fileSize ?? Math.ceil((asset.base64.length * 3) / 4);
    if (bytes > MAX_PHOTO_BYTES) {
      return setNotice({ variant: "error", message: "That photo is over 10 MB. Choose a smaller one." });
    }
    setUploading(true);
    try {
      await user.setProfileImage({ file: `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}` });
      await user.reload();
      posthog?.capture("profile_updated", { field: "photo" });
      lightImpact();
      setNotice({ variant: "success", message: "Your photo is updated." });
    } catch (e) {
      setNotice({ variant: "error", message: authErrorMessage(e, "profile: setProfileImage()") });
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    setNotice(undefined);
    setUploading(true);
    try {
      await user.setProfileImage({ file: null });
      await user.reload();
      posthog?.capture("profile_updated", { field: "photo" });
      setNotice({ variant: "success", message: "Your photo is removed." });
    } catch (e) {
      setNotice({ variant: "error", message: authErrorMessage(e, "profile: setProfileImage(null)") });
    } finally {
      setUploading(false);
    }
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      >
        <ScreenHeader title="Personal info" />

        <View className="items-center gap-4">
          <View className="size-[120px] overflow-hidden rounded-full bg-highlight-soft">
            {user.imageUrl && (
              <Image source={{ uri: user.imageUrl }} contentFit="cover" style={{ flex: 1 }} accessibilityLabel="Your profile photo" />
            )}
            {uploading && (
              <View className="absolute inset-0 items-center justify-center bg-scrim">
                <ActivityIndicator color={colors.white} />
              </View>
            )}
          </View>
          <View className="flex-row gap-3">
            <Button title="Change photo" variant="secondary" leading={Camera} disabled={uploading} onPress={changePhoto} />
            {user.hasImage && <Button title="Remove" variant="secondary" disabled={uploading} onPress={removePhoto} />}
          </View>
        </View>

        <View className="gap-3">
          <Input
            label="Full name"
            showLabel
            icon={UserRound}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setNameError(undefined);
            }}
            invalid={!!nameError}
            autoComplete="name"
            textContentType="name"
            autoCapitalize="words"
            returnKeyType="next"
          />
          <Input
            label="Home city"
            showLabel
            icon={MapPin}
            placeholder="e.g. San Francisco, CA"
            value={city}
            onChangeText={(v) => {
              setCity(v);
              setCityError(undefined);
            }}
            invalid={!!cityError}
            maxLength={80}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={save}
          />
          {email && <Input label="Email" showLabel icon={Mail} value={email} editable={false} />}
          {email && <Text variant="caption">To change your email, contact Roam support.</Text>}
        </View>

        {(nameError || cityError) && <Alert variant="error" message={(nameError ?? cityError)!} />}
        {notice && <Alert variant={notice.variant} message={notice.message} onDismiss={() => setNotice(undefined)} />}

        <Button title="Save" loading={saving} disabled={!nameChanged && !cityChanged} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
