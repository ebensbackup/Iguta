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
console.log('Updated AndroidManifest.xml with notifications, mic, and Android TV support.');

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
