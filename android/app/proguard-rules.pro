# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# --- KIDAPro Custom Rules ---

# 1. تجاهل التحذيرات الخاصة بالكلاسات المفقودة (وهو الحل للخطأ الذي ظهر لك)
-ignorewarnings
-dontwarn **

# 2. حماية مكتبات Capacitor و Cordova
-keep class com.getcapacitor.** { *; }
-keep class org.apache.cordova.** { *; }

# 3. حماية مكتبات Firebase و OneSignal
-keep class com.google.firebase.** { *; }
-keep class com.onesignal.** { *; }
-keep class com.google.android.gms.** { *; }

# حماية إضافية لبيانات Firebase (التي تمنع ضياع الإشعارات التلقائية)
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses

# حماية كلاسات الـ Messaging لضمان وصول "حالة الطلب"
-keep class com.google.firebase.messaging.** { *; }
-keep public class * extends com.google.firebase.messaging.FirebaseMessagingService
