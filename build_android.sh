#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v flutter >/dev/null
mkdir -p assets/audio
python3 - <<'PY'
import wave, math, struct
from pathlib import Path
for name, notes, duration in [('correct',(660,880),.16),('wrong',(220,140),.23),('tick',(1000,),.055)]:
    rate=22050
    samples=int(duration*rate)
    with wave.open(str(Path('assets/audio')/(name+'.wav')),'wb') as w:
        w.setparams((1,2,rate,0,'NONE','not compressed'))
        data=[]
        for i in range(samples):
            t=i/rate
            j=min(len(notes)-1,int(t/duration*len(notes)))
            env=min(1,t/.006)*max(0,1-t/duration)**1.5
            data.append(int(10500*env*math.sin(2*math.pi*notes[j]*t)))
        w.writeframes(struct.pack('<'+'h'*len(data),*data))
PY
if [ ! -d android ]; then
  flutter create --platforms=android --org com.quantblitz --project-name math_blitz --no-pub .
fi
rm -f test/widget_test.dart
sed -i 's/android:label="math_blitz"/android:label="Quant Blitz"/g' android/app/src/main/AndroidManifest.xml
python3 - <<'PY'
from pathlib import Path
p=Path('android/app/src/main/AndroidManifest.xml')
s=p.read_text()
if 'android.permission.INTERNET' not in s:
    s=s.replace('<application', '<uses-permission android:name="android.permission.INTERNET" />\n    <application',1)
    p.write_text(s)
PY
flutter pub get
flutter analyze --no-fatal-infos --no-fatal-warnings
flutter test
flutter build apk --release
printf '\nAPK: build/app/outputs/flutter-apk/app-release.apk\n'
