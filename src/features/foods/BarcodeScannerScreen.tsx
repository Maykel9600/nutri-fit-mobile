import Ionicons from '@expo/vector-icons/Ionicons';
import { type BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { foodRepository } from '@/data/repositories/foodRepository';
import { useDiaryTarget } from '@/features/diary/diaryParams';
import { isBarcode } from '@/domain/foods/query';
import { useI18n } from '@/i18n/useI18n';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { foodErrorMessage } from './errorMessage';

/** Códigos de producto alimentario (EAN/UPC); ignorar QR evita lecturas accidentales. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

type Lookup =
  | { status: 'scanning' }
  | { status: 'loading'; code: string }
  | { status: 'not-found'; code: string }
  | { status: 'error'; code: string; message: string };

export function BarcodeScannerScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) return <StateView kind="loading" />;
  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera-outline" size={48} color={colors.muted} />
        <Text style={styles.title}>{t('scan.permissionTitle')}</Text>
        <Text style={styles.body}>
          {t('scan.permissionBody')}
        </Text>
        {permission.canAskAgain ? (
          <PrimaryButton label={t('scan.allow')} onPress={() => void requestPermission()} />
        ) : (
          <PrimaryButton label={t('scan.openSettings')} onPress={() => void Linking.openSettings()} />
        )}
        <SecondaryButton label={t('scan.typeCode')} onPress={() => router.back()} />
      </View>
    );
  }
  return <Scanner />;
}

function Scanner() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const target = useDiaryTarget();
  const isFocused = useIsFocused();
  const [torch, setTorch] = useState(false);
  const [lookup, setLookup] = useState<Lookup>({ status: 'scanning' });
  // El evento llega varias veces por segundo: el ref bloquea de forma síncrona.
  const busy = useRef(false);

  const find = async (code: string) => {
    setLookup({ status: 'loading', code });
    try {
      const { food } = await foodRepository.getByBarcode(code);
      if (!food) {
        setLookup({ status: 'not-found', code });
        return;
      }
      router.replace({ pathname: '/add-food', params: { foodId: food.id, ...target } });
    } catch (e) {
      setLookup({ status: 'error', code, message: foodErrorMessage(e, t) });
    }
  };

  const onScanned = ({ data }: BarcodeScanningResult) => {
    const code = data.trim();
    if (busy.current || !isBarcode(code)) return;
    busy.current = true;
    void find(code);
  };

  const scanAgain = () => {
    busy.current = false;
    setLookup({ status: 'scanning' });
  };

  return (
    <View style={styles.screen}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        active={isFocused}
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={lookup.status === 'scanning' ? onScanned : undefined}
      />

      <View style={styles.overlay} pointerEvents="box-none">
        <View style={styles.frame} accessibilityElementsHidden />
        <Text style={styles.hint}>{t('scan.hint')}</Text>
        <Pressable
          onPress={() => setTorch((on) => !on)}
          style={styles.torch}
          accessibilityRole="button"
          accessibilityLabel={t(torch ? 'scan.torchOff' : 'scan.torchOn')}
        >
          <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      {lookup.status !== 'scanning' ? (
        <View style={styles.sheet} accessibilityLiveRegion="polite">
          {lookup.status === 'loading' ? (
            <>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.body}>{t('scan.searching', { code: lookup.code })}</Text>
            </>
          ) : (
            <>
              <Text style={styles.title}>
                {t(lookup.status === 'not-found' ? 'scan.notFound' : 'scan.failed')}
              </Text>
              <Text style={styles.body}>
                {lookup.status === 'not-found'
                  ? t('scan.notFoundBody', {
                      code: lookup.code,
                      source: foodRepository.source === 'off' ? 'Open Food Facts' : 'USDA',
                    })
                  : lookup.message}
              </Text>
              {lookup.status === 'error' ? (
                <PrimaryButton label={t('common.retry')} onPress={() => void find(lookup.code)} />
              ) : (
                <PrimaryButton label={t('scan.another')} onPress={scanAgain} />
              )}
              <SecondaryButton label={t('scan.byName')} onPress={() => router.back()} />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} style={styles.primary} accessibilityRole="button">
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} style={styles.secondary} accessibilityRole="button">
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing(8),
    gap: spacing(4),
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  body: { color: colors.muted, textAlign: 'center' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing(5) },
  frame: { width: '80%', height: 160, borderWidth: 3, borderColor: colors.primary, borderRadius: radius },
  hint: {
    color: '#FFFFFF', // siempre sobre la imagen de la cámara

    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
    borderRadius: radius,
    overflow: 'hidden',
  },
  torch: { padding: spacing(3), borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing(6),
    paddingBottom: spacing(10),
    gap: spacing(3),
    alignItems: 'stretch',
  },
  primary: { backgroundColor: colors.primary, borderRadius: radius, paddingVertical: spacing(3.5), alignItems: 'center', alignSelf: 'stretch' },
  primaryText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  secondary: { paddingVertical: spacing(3), alignItems: 'center', alignSelf: 'stretch' },
  secondaryText: { color: colors.primary, fontWeight: '600' },
}));
