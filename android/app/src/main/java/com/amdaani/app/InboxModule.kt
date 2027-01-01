package com.amdaani.app

import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.lang.ref.WeakReference

class InboxModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "NotificationInbox"

    companion object {
        @Volatile private var bridge = WeakReference<ReactApplicationContext>(null)
        fun emit(name: String, payload: WritableMap?) {
            val current = bridge.get() ?: return
            if (current.hasActiveReactInstance()) current.emitDeviceEvent(name, payload)
        }
    }

    override fun initialize() {
        super.initialize()
        bridge = WeakReference(context)
    }

    @ReactMethod
    fun setOwner(owner: String?) {
        context.getSharedPreferences("notificationInbox", Context.MODE_PRIVATE)
            .edit().putString("recipient", owner).remove("owner").apply()
    }

    @ReactMethod
    fun fcmToken(promise: Promise) {
        if (FirebaseApp.getApps(context).none { it.name == FirebaseApp.DEFAULT_APP_NAME }) {
            promise.resolve(null)
            return
        }
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { promise.resolve(it) }
            .addOnFailureListener { promise.reject("FCM_TOKEN", it) }
    }
}

class InboxPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext) = listOf<NativeModule>(InboxModule(reactContext))
    override fun createViewManagers(reactContext: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}
