import os, shutil, subprocess
m='android/app/src/main/AndroidManifest.xml'
s=open(m).read()
perm=''.join(f'    <uses-permission android:name="android.permission.{p}" />\n' for p in
 ['POST_NOTIFICATIONS','USE_EXACT_ALARM','RECEIVE_BOOT_COMPLETED','VIBRATE','RECORD_AUDIO','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION','MODIFY_AUDIO_SETTINGS'])
perm+='    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />\n'
# Epin HP: kendali dari perangkat portable
perm+=''.join(f'    <uses-permission android:name="android.permission.{p}" />\n' for p in
 ['FOREGROUND_SERVICE','FOREGROUND_SERVICE_SPECIAL_USE','WAKE_LOCK','REQUEST_IGNORE_BATTERY_OPTIMIZATIONS','SYSTEM_ALERT_WINDOW',
  'ACCESS_NOTIFICATION_POLICY','READ_CONTACTS','SEND_SMS','CALL_PHONE','ANSWER_PHONE_CALLS','CAMERA'])
perm+='    <uses-permission android:name="com.android.alarm.permission.SET_ALARM" />\n'
perm+='    <uses-feature android:name="android.hardware.telephony" android:required="false" />\n'
perm+='    <uses-feature android:name="android.hardware.camera" android:required="false" />\n'
q='''    <queries>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>
'''
s=s.replace('</manifest>',perm+q+'</manifest>')
s=s.replace('<application','<application\n        android:usesCleartextTraffic="true"',1)
# EPin Portable: layar tersendiri
a='''    <activity android:name=".PortableActivity" android:exported="false"
            android:theme="@android:style/Theme.DeviceDefault.Light.NoActionBar"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|uiMode|keyboardHidden" />
'''
a+='''    <activity android:name=".HpActivity" android:exported="true" android:label="Epin HP"
            android:taskAffinity="id.cahyono.epindigital.hp"
            android:theme="@android:style/Theme.DeviceDefault.Light">
        <intent-filter>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent-filter>
    </activity>
    <service android:name=".HpService" android:exported="false" android:foregroundServiceType="specialUse">
        <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Menjalankan perintah dari perangkat Epin milik pengguna" />
    </service>
    <service android:name=".HpNotif" android:exported="true" android:label="Epin HP"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
        <intent-filter>
            <action android:name="android.service.notification.NotificationListenerService" />
        </intent-filter>
    </service>
    <activity android:name=".HpFoto" android:exported="false" android:excludeFromRecents="true"
            android:taskAffinity="id.cahyono.epindigital.foto" android:screenOrientation="portrait"
            android:theme="@android:style/Theme.DeviceDefault.NoActionBar" />
    <service android:name=".HpAkses" android:exported="true" android:label="Epin HP"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
        <intent-filter>
            <action android:name="android.accessibilityservice.AccessibilityService" />
        </intent-filter>
        <meta-data android:name="android.accessibilityservice" android:resource="@xml/hp_akses" />
    </service>
    <receiver android:name=".HpBoot" android:exported="false">
        <intent-filter>
            <action android:name="android.intent.action.BOOT_COMPLETED" />
            <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
        </intent-filter>
    </receiver>
'''
s=s.replace('</application>',a+'    </application>')
open(m,'w').write(s)
tujuan='android/app/src/main/java/id/cahyono/epindigital/'
for f in ['MainActivity.java','PortableActivity.java','PortablePlugin.java',
          'HpActivity.java','HpService.java','HpNotif.java','HpKontrol.java','HpFilter.java','HpBoot.java',
          'HpAkses.java','HpFoto.java']:
    shutil.copy('android-src/'+f,tujuan+f)
for d,n in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    for f in ['ic_launcher','ic_launcher_round']:
        subprocess.run(['convert','www/icons/icon-512.png','-resize',f'{n}x{n}',f'android/app/src/main/res/mipmap-{d}/{f}.png'],check=True)
shutil.rmtree('android/app/src/main/res/mipmap-anydpi-v26',ignore_errors=True)

res='android/app/src/main/res/'
os.makedirs(res+'xml',exist_ok=True)
open(res+'xml/hp_akses.xml','w').write('''<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagReportViewIds"
    android:canRetrieveWindowContent="true"
    android:canPerformGestures="true"
    android:description="@string/hp_akses_keterangan" />
''')
open(res+'values/hp_strings.xml','w').write('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="hp_akses_keterangan">Membaca layar dan menekan tombol hanya saat diperintah dari perangkat Epin Anda. Bank, autentikator, dan pengaturan sistem diblokir.</string>
</resources>
''')

# Area jam, baterai, dan sinyal: latar putih dengan ikon gelap
st='android/app/src/main/res/values/styles.xml'
x=open(st).read()
x=x.replace('Theme.AppCompat.DayNight.NoActionBar','Theme.AppCompat.Light.NoActionBar')
tambah=''.join(f'        <item name="{k}">{v}</item>\n' for k,v in [('android:windowBackground','@android:color/white'),('android:statusBarColor','@android:color/white'),('android:windowLightStatusBar','true'),('android:navigationBarColor','@android:color/black')])
i=x.index('</style>', x.index('name="AppTheme.NoActionBar"'))
x=x[:i]+tambah+x[i:]
open(st,'w').write(x)

g='android/app/build.gradle'
x=open(g).read().replace('versionCode 1','versionCode 4').replace('versionName "1.0"','versionName "4.0"')
x+='''
dependencies {
    implementation platform('org.jetbrains.kotlin:kotlin-bom:1.9.25')
    implementation 'com.squareup.okhttp3:okhttp:4.12.0'
}
'''
open(g,'w').write(x)
