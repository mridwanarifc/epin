import shutil, subprocess
m='android/app/src/main/AndroidManifest.xml'
s=open(m).read()
perm=''.join(f'    <uses-permission android:name="android.permission.{p}" />\n' for p in
 ['POST_NOTIFICATIONS','USE_EXACT_ALARM','RECEIVE_BOOT_COMPLETED','VIBRATE','RECORD_AUDIO','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION','MODIFY_AUDIO_SETTINGS'])
perm+='    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />\n'
q='''    <queries>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
    </queries>
'''
s=s.replace('</manifest>',perm+q+'</manifest>')
s=s.replace('<application','<application\n        android:usesCleartextTraffic="true"',1)
# EPin Portable: layar tersendiri
a='''    <activity android:name=".PortableActivity" android:exported="false"
            android:theme="@android:style/Theme.DeviceDefault.Light.NoActionBar"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|uiMode|keyboardHidden" />
'''
s=s.replace('</application>',a+'    </application>')
open(m,'w').write(s)
tujuan='android/app/src/main/java/id/cahyono/epindigital/'
for f in ['MainActivity.java','PortableActivity.java','PortablePlugin.java']:
    shutil.copy('android-src/'+f,tujuan+f)
for d,n in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    for f in ['ic_launcher','ic_launcher_round']:
        subprocess.run(['convert','www/icons/icon-512.png','-resize',f'{n}x{n}',f'android/app/src/main/res/mipmap-{d}/{f}.png'],check=True)
shutil.rmtree('android/app/src/main/res/mipmap-anydpi-v26',ignore_errors=True)

# Area jam, baterai, dan sinyal: latar putih dengan ikon gelap
st='android/app/src/main/res/values/styles.xml'
x=open(st).read()
x=x.replace('Theme.AppCompat.DayNight.NoActionBar','Theme.AppCompat.Light.NoActionBar')
tambah=''.join(f'        <item name="{k}">{v}</item>\n' for k,v in [('android:windowBackground','@android:color/white'),('android:statusBarColor','@android:color/white'),('android:windowLightStatusBar','true'),('android:navigationBarColor','@android:color/black')])
i=x.index('</style>', x.index('name="AppTheme.NoActionBar"'))
x=x[:i]+tambah+x[i:]
open(st,'w').write(x)

g='android/app/build.gradle'
x=open(g).read().replace('versionCode 1','versionCode 3').replace('versionName "1.0"','versionName "3.0"')
x+='''
dependencies {
    implementation platform('org.jetbrains.kotlin:kotlin-bom:1.9.25')
    implementation 'com.squareup.okhttp3:okhttp:4.12.0'
}
'''
open(g,'w').write(x)
