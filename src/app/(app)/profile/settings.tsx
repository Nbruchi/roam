import { useClerk, useSession, useUser } from "@clerk/expo";
import type { SessionWithActivitiesResource } from "@clerk/expo/types";
import { useFocusEffect, useRouter } from "expo-router";
import { KeyRound, LogOut, Smartphone, Trash2 } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DeleteAccountSheet } from "@/components/profile/delete-account-sheet";
import { ScreenHeader } from "@/components/profile/screen-header";
import { Alert, Button, Dialog, Icon, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { authErrorMessage, isReverificationCancelled } from "@/lib/auth/errors";
import { useSensitiveAction } from "@/lib/auth/reverify";
import { deviceLabel, deviceLocation, lastActiveLabel } from "@/lib/profile";

type Devices = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; list: SessionWithActivitiesResource[] };

/** Devices signed in to this account, password, sign out, and account deletion. */
export default function Settings() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();
  const { session } = useSession();
  const { signOut } = useClerk();
  const [devices, setDevices] = useState<Devices>({ status: "loading" });
  const [busyId, setBusyId] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const list = await user.getSessions();
      // This device first, then most recently active.
      list.sort((a, b) =>
        a.id === session?.id ? -1 : b.id === session?.id ? 1 : b.lastActiveAt.getTime() - a.lastActiveAt.getTime(),
      );
      setDevices({ status: "ready", list });
    } catch (e) {
      setDevices({ status: "error", message: authErrorMessage(e, "settings: getSessions()") });
    }
  }, [user, session?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const revoke = useSensitiveAction((targets: SessionWithActivitiesResource[]) =>
    Promise.all(targets.map((s) => s.revoke())),
  );
  const remove = useSensitiveAction(() => user!.delete());

  const others = devices.status === "ready" ? devices.list.filter((s) => s.id !== session?.id) : [];

  const signOutDevices = async (targets: SessionWithActivitiesResource[], key: string) => {
    setBusyId(key);
    setNotice(undefined);
    try {
      await revoke.run(targets);
      posthog?.capture("session_revoked", { count: targets.length });
      await load();
    } catch (e) {
      if (!isReverificationCancelled(e)) setNotice(authErrorMessage(e, "settings: session.revoke()"));
    } finally {
      setBusyId(undefined);
    }
  };

  const doSignOut = async () => {
    setSignOutOpen(false);
    setSigningOut(true);
    setNotice(undefined);
    try {
      // Capture before Clerk clears the session; the root identity bridge then resets PostHog.
      posthog?.capture("signed_out");
      await signOut();
    } catch (e) {
      setNotice(authErrorMessage(e, "settings: signOut()"));
      setSigningOut(false);
    }
  };

  const deleteAccount = async () => {
    // Close the confirm sheet first so the reverify sheet never stacks on it.
    setDeleteOpen(false);
    setDeleting(true);
    setNotice(undefined);
    try {
      await remove.run();
      // The session is gone; the (app) guard sends the guest to sign in and the identity bridge resets PostHog.
      posthog?.capture("account_deleted");
    } catch (e) {
      if (!isReverificationCancelled(e)) setNotice(authErrorMessage(e, "settings: user.delete()"));
      setDeleting(false);
    }
  };

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      >
        <ScreenHeader title="Settings" />

        <View className="gap-3">
          <Text variant="section">Devices</Text>
          <Text variant="caption">Where you&apos;re signed in to Roam.</Text>
          {devices.status === "loading" && (
            <View className="gap-2">
              <View className="h-[72px] rounded-xl bg-surface-alt" />
              <View className="h-[72px] rounded-xl bg-surface-alt" />
            </View>
          )}
          {devices.status === "error" && (
            <>
              <Alert variant="error" message={devices.message} />
              <Button title="Try again" variant="secondary" onPress={() => {
                setDevices({ status: "loading" });
                load();
              }} />
            </>
          )}
          {devices.status === "ready" && (
            <View className="overflow-hidden rounded-xl border border-line">
              {devices.list.map((s, i) => {
                const current = s.id === session?.id;
                const place = deviceLocation(s.latestActivity);
                return (
                  <View key={s.id} className={i > 0 ? "border-t border-line" : undefined}>
                    <View className="min-h-[72px] flex-row items-center gap-3 px-4 py-3">
                      <View className="size-11 items-center justify-center rounded-lg bg-surface-alt">
                        <Icon icon={Smartphone} />
                      </View>
                      <View className="flex-1">
                        <Text variant="label" numberOfLines={1}>
                          {deviceLabel(s.latestActivity)}
                        </Text>
                        <Text variant="caption" numberOfLines={1}>
                          {current ? "This device" : lastActiveLabel(s.lastActiveAt)}
                          {place ? ` · ${place}` : ""}
                        </Text>
                      </View>
                      {!current && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Sign out ${deviceLabel(s.latestActivity)}`}
                          disabled={!!busyId}
                          onPress={() => signOutDevices([s], s.id)}
                          className="rounded-full px-3 py-2 active:bg-surface-alt"
                        >
                          <Text variant="label" className={busyId ? "text-ink-muted" : "text-danger"}>
                            {busyId === s.id ? "Signing out…" : "Sign out"}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {others.length > 1 && (
            <Button
              title="Sign out of all other devices"
              variant="secondary"
              loading={busyId === "all"}
              disabled={!!busyId}
              onPress={() => signOutDevices(others, "all")}
            />
          )}
        </View>

        {notice && <Alert variant="error" message={notice} onDismiss={() => setNotice(undefined)} />}

        <View className="gap-3">
          <Text variant="section">Account</Text>
          <Button
            title={user?.passwordEnabled === false ? "Set a password" : "Change password"}
            variant="secondary"
            leading={KeyRound}
            onPress={() => router.push("/profile/password")}
          />
          <Button title="Sign out" variant="secondary" leading={LogOut} loading={signingOut} onPress={() => setSignOutOpen(true)} />
          {user?.deleteSelfEnabled ? (
            <Pressable
              accessibilityRole="button"
              disabled={deleting}
              onPress={() => setDeleteOpen(true)}
              className="flex-row items-center justify-center gap-2 py-3 active:opacity-70"
            >
              <Icon icon={Trash2} size={20} color="danger" />
              <Text variant="label" className="text-danger">
                {deleting ? "Deleting account…" : "Delete account"}
              </Text>
            </Pressable>
          ) : (
            <Text variant="caption" className="text-center">
              To delete your account, contact Roam support.
            </Text>
          )}
        </View>
      </ScrollView>

      <Dialog
        isPresented={signOutOpen}
        onDismiss={() => setSignOutOpen(false)}
        icon={LogOut}
        title="Sign out?"
        message="You'll need to sign in again to use Roam on this device."
      >
        <Button title="Sign out" variant="danger" onPress={doSignOut} />
        <Button title="Cancel" variant="secondary" onPress={() => setSignOutOpen(false)} />
      </Dialog>
      <DeleteAccountSheet
        isPresented={deleteOpen}
        onDismiss={() => setDeleteOpen(false)}
        onConfirm={deleteAccount}
      />
      {revoke.sheet}
      {remove.sheet}
    </View>
  );
}
