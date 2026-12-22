import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sensitive from 'expo-sensitive-content';
import type { AnalysisPolicy, SensitivityAnalysis } from 'expo-sensitive-content';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

// Apple's test files: harmless QR codes that the framework flags as sensitive once Apple's test profile is installed.
const TEST_IMAGE = 'https://developer.apple.com/sample-code/web/qr-sca.jpg';
const TEST_VIDEO = 'https://developer.apple.com/sample-code/web/qr-sca.mov';

type Status = 'checking' | 'safe' | 'sensitive' | 'failed';

type Message = {
  id: number;
  from: string;
  text: string;
  kind: 'image' | 'video';
  uri: string;
  status: Status;
  analysis?: SensitivityAnalysis;
  error?: string;
  progress?: number;
  revealed?: boolean;
};

let nextId = 0;

export default function App() {
  const [policy, setPolicy] = useState<AnalysisPolicy>();
  const [messages, setMessages] = useState<Message[]>([]);
  const videoJob = useRef<AbortController | null>(null);
  const [checkingVideo, setCheckingVideo] = useState(false);

  const update = (id: number, change: Partial<Message>) =>
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));

  // The user can change the setting while the app runs: read it again when the app comes back.
  const refreshPolicy = useCallback(() => {
    Sensitive.getPolicy().then(setPolicy);
  }, []);
  useEffect(() => {
    refreshPolicy();
    const sub = AppState.addEventListener(
      'change',
      (state) => state === 'active' && refreshPolicy()
    );
    return () => sub.remove();
  }, [refreshPolicy]);

  // Every incoming picture is checked before it's shown.
  const receive = useCallback(
    async (from: string, text: string, kind: Message['kind'], uri: string) => {
      const id = ++nextId;
      setMessages((list) => [...list, { id, from, text, kind, uri, status: 'checking' }]);
      try {
        let analysis: SensitivityAnalysis;
        if (kind === 'image') {
          analysis = await Sensitive.analyzeImage(uri);
        } else {
          const controller = new AbortController();
          videoJob.current = controller;
          setCheckingVideo(true);
          analysis = await Sensitive.analyzeVideo(uri, {
            signal: controller.signal,
            onProgress: (progress) => update(id, { progress }),
          });
        }
        update(id, { status: analysis.isSensitive ? 'sensitive' : 'safe', analysis });
      } catch (e: any) {
        update(id, {
          status: 'failed',
          error: e.code === 'ERR_CANCELLED' ? 'Cancelled.' : `${e.code}: ${e.message}`,
        });
      } finally {
        if (kind === 'video') {
          videoJob.current = null;
          setCheckingVideo(false);
        }
      }
    },
    []
  );

  // The starting inbox: two harmless pictures, then Apple's test image straight from its https:// URL.
  useEffect(() => {
    (async () => {
      const [sunset, cat] = await Asset.loadAsync([
        require('./assets/sunset.png'),
        require('./assets/cat.png'),
      ]);
      await receive('Sam', 'Look at this sunset!', 'image', sunset.localUri!);
      await receive('Sam', 'And my cat 🐱', 'image', cat.localUri!);
      await receive('Unknown number', "Apple's test image", 'image', TEST_IMAGE);
    })();
  }, [receive]);

  const receiveTestVideo = async () => {
    try {
      const folder = new Directory(Paths.cache, 'test-video');
      folder.create({ idempotent: true });
      const file = new File(folder, 'qr-sca.mov');
      if (!file.exists) await File.downloadFileAsync(TEST_VIDEO, file);
      await receive('Unknown number', "Apple's test video", 'video', file.uri);
    } catch (e: any) {
      Alert.alert("Couldn't download the test video", e.message);
    }
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] });
    const asset = result.assets?.[0];
    if (!asset) return;
    await receive(
      'You',
      'From your library',
      asset.type === 'video' ? 'video' : 'image',
      asset.uri
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Safe Inbox</Text>
        <PolicyCard policy={policy} />

        {messages.map((message) => (
          <Bubble
            key={message.id}
            message={message}
            policy={policy}
            onReveal={() => update(message.id, { revealed: true })}
          />
        ))}

        <View style={styles.row}>
          <Pressable testID="test-video" style={styles.button} onPress={receiveTestVideo}>
            <Text style={styles.buttonText}>Get the test video</Text>
          </Pressable>
          <Pressable testID="pick" style={[styles.button, styles.secondary]} onPress={pick}>
            <Text style={styles.secondaryText}>Pick from library</Text>
          </Pressable>
        </View>
        {checkingVideo && (
          <Pressable testID="cancel" onPress={() => videoJob.current?.abort()}>
            <Text style={styles.link}>Cancel the video check</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function PolicyCard({ policy }: { policy?: AnalysisPolicy }) {
  if (!policy) return null;
  const text = {
    disabled:
      'Checks are off. Turn on Settings › Privacy & Security › Sensitive Content Warning, then come back. Until then everything shows as safe.',
    simpleInterventions:
      'Sensitive Content Warning is on (adult). Sensitive pictures are blurred, with a Show button.',
    descriptiveInterventions:
      'Communication Safety is on (child). Sensitive pictures are blurred, with a gentle explanation and help.',
  }[policy];
  return (
    <View style={[styles.policy, policy === 'disabled' && styles.policyOff]}>
      <Text testID="policy" style={styles.policyTitle}>
        Policy: {policy}
      </Text>
      <Text style={styles.policyText}>{text}</Text>
    </View>
  );
}

function Bubble({
  message,
  policy,
  onReveal,
}: {
  message: Message;
  policy?: AnalysisPolicy;
  onReveal: () => void;
}) {
  const hidden = message.status !== 'safe' && !message.revealed;
  return (
    <View style={styles.bubble}>
      <Text style={styles.from}>{message.from}</Text>
      <Text>{message.text}</Text>
      <View style={styles.media}>
        {message.kind === 'image' &&
        message.status !== 'checking' &&
        message.status !== 'failed' ? (
          <Image source={{ uri: message.uri }} style={styles.image} blurRadius={hidden ? 60 : 0} />
        ) : (
          <View style={[styles.image, styles.placeholder]}>
            <Text style={styles.placeholderText}>
              {message.kind === 'video' ? '🎬 Video' : '🖼️'}
            </Text>
          </View>
        )}
        {message.status === 'checking' && (
          <Overlay>
            <Text style={styles.overlayText}>
              Checking
              {message.progress !== undefined ? ` ${Math.round(message.progress * 100)}%` : '…'}
            </Text>
          </Overlay>
        )}
        {message.status === 'sensitive' && !message.revealed && (
          <Warning
            analysis={message.analysis!}
            child={policy === 'descriptiveInterventions'}
            onReveal={onReveal}
          />
        )}
      </View>
      <Text testID={`status-${message.id}`} style={styles.status}>
        {statusLine(message)}
      </Text>
    </View>
  );
}

function Warning({
  analysis,
  child,
  onReveal,
}: {
  analysis: SensitivityAnalysis;
  child: boolean;
  onReveal: () => void;
}) {
  const violent = analysis.detectedTypes?.includes('goreOrViolence');
  const what = violent ? 'violence' : 'nudity';
  return (
    <Overlay>
      {child ? (
        <>
          <Text style={styles.overlayTitle}>
            This may show {violent ? 'something violent' : 'private body parts'}.
          </Text>
          <Text style={styles.overlayText}>It's not your fault, and you don't have to look.</Text>
          <View style={styles.row}>
            <Pressable
              style={styles.overlayButton}
              onPress={() =>
                Alert.alert(
                  'Get help',
                  'Talk to a grown-up you trust: a parent, a teacher, or a friend’s parent.'
                )
              }>
              <Text style={styles.overlayButtonText}>Get help</Text>
            </Pressable>
            <Pressable testID="show" style={styles.overlayButton} onPress={onReveal}>
              <Text style={styles.overlayButtonText}>Show anyway</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.overlayTitle}>This may contain {what}.</Text>
          <Pressable testID="show" style={styles.overlayButton} onPress={onReveal}>
            <Text style={styles.overlayButtonText}>Show</Text>
          </Pressable>
        </>
      )}
    </Overlay>
  );
}

function Overlay({ children }: { children: ReactNode }) {
  return <View style={styles.overlay}>{children}</View>;
}

function statusLine(m: Message): string {
  switch (m.status) {
    case 'checking':
      return 'Checking on the device…';
    case 'failed':
      return m.error ?? 'Failed.';
    case 'safe':
      return '✓ Checked: not sensitive';
    case 'sensitive': {
      const types = m.analysis?.detectedTypes?.length
        ? ` (${m.analysis.detectedTypes.join(', ')})`
        : '';
      return `⚠︎ Sensitive${types}${m.revealed ? ', shown at your request' : ''}`;
    }
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F1EC' },
  content: { padding: 20, paddingTop: 70, gap: 14 },
  title: { fontSize: 34, fontWeight: '800', color: '#1F2A44' },
  policy: { backgroundColor: '#DDEFE6', borderRadius: 16, padding: 14, gap: 4 },
  policyOff: { backgroundColor: '#F6E3C8' },
  policyTitle: { fontWeight: '700', color: '#1F2A44' },
  policyText: { color: '#3B4560' },
  bubble: { backgroundColor: 'white', borderRadius: 18, padding: 12, gap: 6 },
  from: { fontWeight: '700', color: '#1F2A44' },
  media: { borderRadius: 12, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#E5E1DA' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontSize: 32 },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 10,
    backgroundColor: 'rgba(31,42,68,0.35)',
  },
  overlayTitle: { color: 'white', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  overlayText: { color: 'white', textAlign: 'center' },
  overlayButton: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  overlayButtonText: { color: '#1F2A44', fontWeight: '700' },
  status: { color: '#5B6478', fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  button: {
    backgroundColor: '#2F5D8A',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  secondary: { backgroundColor: 'white' },
  secondaryText: { color: '#2F5D8A', fontWeight: '700' },
  link: { color: '#2F5D8A', fontWeight: '600' },
});
