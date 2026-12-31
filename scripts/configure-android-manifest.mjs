import fs from 'fs';
import path from 'path';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found. Run "npx cap add android" first.');
  process.exit(1);
}

let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissionsAndFeatures = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  '<uses-feature android:name="android.software.leanback" android:required="false" />',
  '<uses-feature android:name="android.hardware.touchscreen" android:required="false" />',
  '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
];

if (!manifest.includes('android.intent.action.TTS_SERVICE')) {
  manifest = manifest.replace(
    /(<manifest[^>]*>)/,
    `$1\n    <queries>\n        <intent>\n            <action android:name="android.intent.action.TTS_SERVICE" />\n        </intent>\n    </queries>`,
  );
}

const missingPerms = permissionsAndFeatures.filter(
  (line) => !manifest.includes(line),
);
if (missingPerms.length > 0) {
  manifest = manifest.replace(
    /(<manifest[^>]*>)/,
    `$1\n    ${missingPerms.join('\n    ')}`,
  );
}

if (!manifest.includes('android:banner=')) {
  manifest = manifest.replace(
    '<application',
    '<application\n        android:banner="@drawable/tv_banner"',
  );
}

if (!manifest.includes('android.intent.category.LEANBACK_LAUNCHER')) {
  manifest = manifest.replace(
    '<category android:name="android.intent.category.LAUNCHER" />',
    '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />',
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('Updated AndroidManifest.xml with notifications, mic, TTS queries, and Android TV support.');

// Generate native IgutaAudioPlugin.java wrapping Android TextToSpeech so pronunciation works offline inside the APK
const javaSrcRoot = path.join(androidDir, 'app', 'src', 'main', 'java');
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainActivityPath = findMainActivity(javaSrcRoot);
if (mainActivityPath) {
  const pkgDir = path.dirname(mainActivityPath);
  const mainActivitySource = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = mainActivitySource.match(/package\s+([a-zA-Z0-9_.]+)\s*;/);
  const packageName = pkgMatch ? pkgMatch[1] : 'com.igutapath.app';

  const pluginJava = `package ${packageName};

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "IgutaAudio")
public class IgutaAudioPlugin extends Plugin {
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private volatile boolean ttsFailed = false;
    private final ConcurrentHashMap<String, PluginCall> pendingCalls = new ConcurrentHashMap<>();
    private PluginCall queuedSpeakCall = null;

    @Override
    public void load() {
        super.load();
        initTts();
    }

    private synchronized void initTts() {
        if (tts != null) return;
        try {
            tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
                if (status == TextToSpeech.SUCCESS && tts != null) {
                    Locale[] candidates = new Locale[] {
                        Locale.forLanguageTag("en-NG"),
                        Locale.UK,
                        Locale.US,
                        Locale.getDefault()
                    };
                    for (Locale loc : candidates) {
                        int res = tts.setLanguage(loc);
                        if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                            break;
                        }
                    }
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {}

                        @Override
                        public void onDone(String utteranceId) {
                            PluginCall call = pendingCalls.remove(utteranceId);
                            if (call != null) {
                                JSObject ret = new JSObject();
                                ret.put("spoken", true);
                                call.resolve(ret);
                            }
                        }

                        @Override
                        public void onError(String utteranceId) {
                            PluginCall call = pendingCalls.remove(utteranceId);
                            if (call != null) {
                                JSObject ret = new JSObject();
                                ret.put("spoken", false);
                                ret.put("reason", "tts_utterance_error");
                                call.resolve(ret);
                            }
                        }
                    });
                    ttsReady = true;
                    ttsFailed = false;
                    if (queuedSpeakCall != null) {
                        PluginCall waiting = queuedSpeakCall;
                        queuedSpeakCall = null;
                        performSpeak(waiting);
                    }
                } else {
                    ttsFailed = true;
                    if (queuedSpeakCall != null) {
                        PluginCall waiting = queuedSpeakCall;
                        queuedSpeakCall = null;
                        JSObject ret = new JSObject();
                        ret.put("spoken", false);
                        ret.put("reason", "tts_init_failed");
                        waiting.resolve(ret);
                    }
                }
            });
        } catch (Exception ex) {
            ttsFailed = true;
        }
    }

    private void performSpeak(PluginCall call) {
        String text = call.getString("text", "").trim();
        if (text.isEmpty() || tts == null || !ttsReady) {
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            ret.put("reason", "tts_not_ready");
            call.resolve(ret);
            return;
        }
        Float rateVal = call.getFloat("rate", 0.92f);
        float rate = rateVal != null ? Math.max(0.4f, Math.min(1.5f, rateVal)) : 0.92f;
        tts.setSpeechRate(rate);
        tts.setPitch(1.0f);
        String utteranceId = UUID.randomUUID().toString();
        pendingCalls.put(utteranceId, call);
        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
        int result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
        if (result == TextToSpeech.ERROR) {
            pendingCalls.remove(utteranceId);
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            ret.put("reason", "tts_speak_error");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        if (ttsReady) {
            performSpeak(call);
            return;
        }
        if (ttsFailed) {
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            ret.put("reason", "tts_unavailable");
            call.resolve(ret);
            return;
        }
        queuedSpeakCall = call;
        initTts();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) {
            tts.stop();
        }
        for (PluginCall pending : pendingCalls.values()) {
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            pending.resolve(ret);
        }
        pendingCalls.clear();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.handleOnDestroy();
    }
}
`;

  fs.writeFileSync(path.join(pkgDir, 'IgutaAudioPlugin.java'), pluginJava, 'utf8');

  if (!mainActivitySource.includes('IgutaAudioPlugin.class')) {
    let updatedMain = mainActivitySource;
    if (updatedMain.includes('super.onCreate(savedInstanceState);')) {
      updatedMain = updatedMain.replace(
        'super.onCreate(savedInstanceState);',
        'registerPlugin(IgutaAudioPlugin.class);\n        super.onCreate(savedInstanceState);',
      );
    } else {
      updatedMain = updatedMain.replace(
        'public class MainActivity extends BridgeActivity {',
        'public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(IgutaAudioPlugin.class);\n        super.onCreate(savedInstanceState);\n    }',
      );
    }
    fs.writeFileSync(mainActivityPath, updatedMain, 'utf8');
  }
  console.log('Generated and registered native IgutaAudioPlugin.java for offline Android TTS.');
}

const icon512 = path.join(root, 'public', 'pwa-512x512.png');
const icon192 = path.join(root, 'public', 'pwa-192x192.png');
const iconMaskable = path.join(root, 'public', 'pwa-maskable-512x512.png');

function copyIfExists(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

copyIfExists(icon512, path.join(resDir, 'drawable', 'tv_banner.png'));
copyIfExists(icon512, path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher.png'));
copyIfExists(icon512, path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher_round.png'));
copyIfExists(icon512, path.join(resDir, 'mipmap-xxhdpi', 'ic_launcher.png'));
copyIfExists(icon512, path.join(resDir, 'mipmap-xxhdpi', 'ic_launcher_round.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-xhdpi', 'ic_launcher.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-xhdpi', 'ic_launcher_round.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-hdpi', 'ic_launcher.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-hdpi', 'ic_launcher_round.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-mdpi', 'ic_launcher.png'));
copyIfExists(icon192, path.join(resDir, 'mipmap-mdpi', 'ic_launcher_round.png'));
copyIfExists(iconMaskable, path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'));

console.log('Copied Iguta Path app icons and Android TV banner into Android resources.');
