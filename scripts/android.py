import shutil, subprocess
m='android/app/src/main/AndroidManifest.xml'
s=open(m).read()
perm=''.join(f'    <uses-permission android:name="android.permission.{p}" />\n' for p in
 ['POST_NOTIFICATIONS','USE_EXACT_ALARM','RECEIVE_BOOT_COMPLETED','VIBRATE','RECORD_AUDIO','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION'])
perm+='    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />\n'
q='''    <queries>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
    </queries>
'''
s=s.replace('</manifest>',perm+q+'</manifest>')
s=s.replace('<application','<application\n        android:usesCleartextTraffic="true"',1)
open(m,'w').write(s)
for d,n in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    for f in ['ic_launcher','ic_launcher_round']:
        subprocess.run(['convert','www/icons/icon-512.png','-resize',f'{n}x{n}',f'android/app/src/main/res/mipmap-{d}/{f}.png'],check=True)
shutil.rmtree('android/app/src/main/res/mipmap-anydpi-v26',ignore_errors=True)
