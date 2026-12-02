import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { CheckCircle2, ShieldAlert, X } from 'lucide-react-native';
import { mobileApi } from '../src/api/client';
import { colors, radii, spacing } from '../src/theme/tokens';
import { formatBDT, formatDateDhaka } from '../src/utils/format';

export default function ScannerScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const extractCode = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/verify\/([A-Za-z0-9-_]+)/i);
    if (match?.[1]) return match[1];
    return trimmed;
  };

  const verifyCode = async (rawCode: string) => {
    const code = extractCode(rawCode);
    if (!code) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await mobileApi.verifyDocument(code);
      setResult(res);
    } catch (err: any) {
      setError(err?.message || 'Document not found or invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Document Verifier</Text>
        <Pressable style={styles.closeBtn} onPress={() => router.back()}>
          <X size={18} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.cameraBox}>
          {!permission ? (
            <ActivityIndicator color={colors.accent} />
          ) : !permission.granted ? (
            <View style={styles.permBox}>
              <Text style={styles.permText}>
                Camera permission is needed to scan QR & Code 128 barcodes.
              </Text>
              <Pressable style={styles.permBtn} onPress={requestPermission}>
                <Text style={styles.permBtnText}>Enable Camera</Text>
              </Pressable>
            </View>
          ) : (
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{
                barcodeTypes: ['qr', 'code128'],
              }}
              onBarcodeScanned={
                scanned
                  ? undefined
                  : ({ data }) => {
                      setScanned(true);
                      setManualCode(data);
                      verifyCode(data);
                    }
              }
            />
          )}
        </View>

        <View style={styles.manualRow}>
          <TextInput
            style={styles.input}
            placeholder="Or enter TOTO-DOC-2026-..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            value={manualCode}
            onChangeText={setManualCode}
          />
          <Pressable
            style={styles.verifyBtn}
            onPress={() => verifyCode(manualCode)}
          >
            <Text style={styles.verifyBtnText}>Verify</Text>
          </Pressable>
        </View>

        {scanned ? (
          <Pressable
            onPress={() => {
              setScanned(false);
              setResult(null);
              setError(null);
            }}
          >
            <Text style={styles.rescanText}>Tap to Scan Another Code</Text>
          </Pressable>
        ) : null}

        {loading ? <ActivityIndicator color={colors.accent} /> : null}

        {error ? (
          <View style={styles.errorCard}>
            <ShieldAlert size={20} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {result?.document ? (
          <View style={styles.verifiedCard}>
            <View style={styles.verifiedHeader}>
              <CheckCircle2 size={20} color={colors.success} />
              <Text style={styles.verifiedTitle}>Authentic TOTO Document</Text>
            </View>
            <Text style={styles.docTitle}>{result.document.title}</Text>
            <Text style={styles.docMeta}>
              Number: {result.document.document_number}
            </Text>
            <Text style={styles.docMeta}>
              Code: {result.document.verification_code}
            </Text>
            {result.document.recipient_name ? (
              <Text style={styles.docMeta}>
                Recipient: {result.document.recipient_name}
              </Text>
            ) : null}
            {result.document.amount ? (
              <Text style={styles.docMeta}>
                Amount: {formatBDT(result.document.amount)}
              </Text>
            ) : null}
            <Text style={styles.docMeta}>
              Issued: {formatDateDhaka(result.document.issued_at)}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  cameraBox: {
    height: 260,
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBox: { padding: spacing.xl, alignItems: 'center', gap: spacing.md },
  permText: { color: colors.textSecondary, textAlign: 'center', fontSize: 13 },
  permBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  permBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  manualRow: { flexDirection: 'row', gap: spacing.sm },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 13,
  },
  verifyBtn: {
    backgroundColor: colors.accent,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  verifyBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  rescanText: {
    color: colors.accent,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: { color: colors.danger, fontSize: 13, flex: 1 },
  verifiedCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.success,
    padding: spacing.lg,
    gap: 6,
  },
  verifiedHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verifiedTitle: { color: colors.success, fontSize: 15, fontWeight: '700' },
  docTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  docMeta: { color: colors.textSecondary, fontSize: 13 },
});
